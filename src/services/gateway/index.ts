/**
 * API gateway (issue #860).
 *
 * Sits in front of the monolith and forwards a route to an extracted service
 * once one is registered for it. Everything else falls through untouched, so
 * this is safe to mount before any service exists — with an empty registry it
 * is a no-op.
 *
 * The migration is a strangler-fig, and the fallback is the point: if a service
 * is unregistered, unhealthy, or its circuit is open, the request goes to the
 * monolith, which still contains the code.
 */

import type { NextFunction, Request, Response } from "express";
import { logger } from "../../utils/logger.utils";
import {
  pickInstance,
  recordInstanceResult,
  resolveService,
} from "./service-registry";
import { canAttempt, recordFailure, recordSuccess } from "./circuit-breaker";
import { buildTraceHeaders } from "./tracing";

export * from "./service-registry";
export * from "./circuit-breaker";
export * from "./tracing";

export interface GatewayOptions {
  /** Upstream timeout before falling back to the monolith. */
  timeoutMs?: number;
  /** Set false to observe routing decisions without forwarding. */
  enabled?: boolean;
}

/**
 * Forward matching requests to their service.
 *
 * Deliberately fails *open*: any error forwarding results in `next()`, so a
 * gateway defect degrades to the pre-migration behaviour instead of taking the
 * route down.
 */
export function gatewayMiddleware(options: GatewayOptions = {}) {
  const timeoutMs = options.timeoutMs ?? 5000;
  const enabled = options.enabled ?? true;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!enabled) return next();

    const definition = resolveService(req.path);
    if (!definition) return next();

    const breakerKey = definition.name;
    if (!canAttempt(breakerKey)) {
      logger.debug({ service: definition.name }, "Circuit open; serving from monolith");
      return next();
    }

    const instance = pickInstance(definition.name);
    if (!instance) return next();

    // Only forward when the original body bytes can be reproduced faithfully.
    // Anything else (e.g. multipart/form-data whose stream has not been read)
    // stays with the monolith instead of being corrupted by re-serialisation.
    const forwardBody = buildForwardBody(req);
    if (!forwardBody.ok) {
      logger.debug(
        { service: definition.name, contentType: req.headers["content-type"] },
        "Request body cannot be forwarded faithfully; serving from monolith",
      );
      return next();
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const target = `${instance.url}${req.originalUrl}`;
      const upstream = await fetch(target, {
        method: req.method,
        headers: {
          ...forwardableHeaders(req),
          ...buildTraceHeaders(req),
        },
        body: forwardBody.body,
        signal: controller.signal,
      });

      recordInstanceResult(definition.name, instance.url, upstream.ok);
      if (upstream.ok) recordSuccess(breakerKey);
      else recordFailure(breakerKey);

      // A 5xx from the service is treated as a service failure and falls back;
      // a 4xx is a real answer about the request and is passed through.
      if (upstream.status >= 500) return next();

      res.status(upstream.status);
      upstream.headers.forEach((value, key) => {
        if (!["content-encoding", "transfer-encoding", "connection"].includes(key)) {
          res.setHeader(key, value);
        }
      });
      res.send(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      recordInstanceResult(definition.name, instance.url, false);
      recordFailure(breakerKey);
      logger.warn(
        {
          service: definition.name,
          error: error instanceof Error ? error.message : String(error),
        },
        "Gateway forward failed; falling back to monolith",
      );
      next();
    } finally {
      clearTimeout(timer);
    }
  };
}

type ForwardBody = { ok: true; body: string | Uint8Array | undefined } | { ok: false };

const JSON_CONTENT_TYPE = /^application\/([\w.+-]+\+)?json$/i;
const URLENCODED_CONTENT_TYPE = /^application\/x-www-form-urlencoded$/i;

/**
 * Work out the body to send upstream without corrupting it.
 *
 * Preference order:
 *  1. No body for GET/HEAD.
 *  2. The raw bytes captured by a body parser (`req.rawBody`), sent verbatim.
 *  3. A body that was already a Buffer/string (e.g. `express.raw`/`express.text`).
 *  4. A parsed JSON or urlencoded body, re-encoded in its original format.
 *
 * Anything else (multipart/form-data, unparsed streams, unknown types) is not
 * forwardable: the caller falls back to the monolith so the stream is left
 * untouched for downstream handlers.
 */
export function buildForwardBody(req: Request): ForwardBody {
  if (["GET", "HEAD"].includes(req.method.toUpperCase())) {
    return { ok: true, body: undefined };
  }

  const rawBody = (req as Request & { rawBody?: unknown }).rawBody;
  if (Buffer.isBuffer(rawBody) || typeof rawBody === "string") {
    return { ok: true, body: rawBody };
  }

  const body: unknown = req.body;
  if (Buffer.isBuffer(body) || typeof body === "string") {
    return { ok: true, body };
  }

  const contentTypeHeader = req.headers["content-type"];
  const contentType =
    typeof contentTypeHeader === "string"
      ? contentTypeHeader.split(";")[0].trim().toLowerCase()
      : "";

  if (!contentType) {
    // No declared body type: only safe when there is effectively no body.
    if (body === undefined || isEmptyObject(body)) {
      return { ok: true, body: undefined };
    }
    return { ok: true, body: JSON.stringify(body) };
  }

  if (JSON_CONTENT_TYPE.test(contentType)) {
    return { ok: true, body: body === undefined ? undefined : JSON.stringify(body) };
  }

  if (URLENCODED_CONTENT_TYPE.test(contentType) && isPlainObject(body)) {
    const encoded = encodeUrlencoded(body);
    if (encoded !== null) return { ok: true, body: encoded };
  }

  return { ok: false };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEmptyObject(value: unknown): boolean {
  return isPlainObject(value) && Object.keys(value).length === 0;
}

function isPrimitive(value: unknown): value is string | number | boolean {
  return ["string", "number", "boolean"].includes(typeof value);
}

/**
 * Re-encode a flat urlencoded body. Returns null for nested structures
 * (qs "extended" parsing) that cannot be reproduced faithfully.
 */
function encodeUrlencoded(body: Record<string, unknown>): string | null {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (Array.isArray(value)) {
      if (!value.every(isPrimitive)) return null;
      for (const item of value) params.append(key, String(item));
    } else if (isPrimitive(value)) {
      params.append(key, String(value));
    } else if (value !== undefined && value !== null) {
      return null;
    }
  }
  return params.toString();
}

/** Hop-by-hop headers must not be forwarded. */
function forwardableHeaders(req: Request): Record<string, string> {
  const skip = new Set([
    "host",
    "connection",
    "keep-alive",
    "transfer-encoding",
    "upgrade",
    "proxy-authorization",
    "content-length",
  ]);

  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (skip.has(key.toLowerCase())) continue;
    if (typeof value === "string") out[key] = value;
  }
  if (!out["content-type"]) out["content-type"] = "application/json";
  return out;
}
