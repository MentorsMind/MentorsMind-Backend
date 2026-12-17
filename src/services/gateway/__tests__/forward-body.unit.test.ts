import type { Request } from "express";

jest.mock("../../../utils/logger.utils", () => ({
  __esModule: true,
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  Logger: jest.fn(),
}));

import { buildForwardBody } from "../index";

function makeReq(partial: {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  rawBody?: unknown;
}): Request {
  return {
    method: partial.method ?? "POST",
    headers: partial.headers ?? {},
    body: partial.body,
    rawBody: partial.rawBody,
  } as unknown as Request;
}

describe("gateway buildForwardBody (#1636)", () => {
  it("sends no body for GET and HEAD", () => {
    expect(buildForwardBody(makeReq({ method: "GET", body: { a: 1 } }))).toEqual({
      ok: true,
      body: undefined,
    });
    expect(buildForwardBody(makeReq({ method: "HEAD" }))).toEqual({ ok: true, body: undefined });
  });

  it("forwards rawBody verbatim when it was captured", () => {
    const raw = Buffer.from('{"signed":"payload"}');
    const result = buildForwardBody(
      makeReq({
        headers: { "content-type": "application/json" },
        body: { signed: "payload" },
        rawBody: raw,
      }),
    );
    expect(result).toEqual({ ok: true, body: raw });
  });

  it("forwards Buffer/string bodies untouched", () => {
    const buf = Buffer.from([0x01, 0x02, 0x03]);
    expect(
      buildForwardBody(makeReq({ headers: { "content-type": "application/octet-stream" }, body: buf })),
    ).toEqual({ ok: true, body: buf });
    expect(
      buildForwardBody(makeReq({ headers: { "content-type": "text/plain" }, body: "hello" })),
    ).toEqual({ ok: true, body: "hello" });
  });

  it("serialises parsed JSON bodies", () => {
    expect(
      buildForwardBody(
        makeReq({ headers: { "content-type": "application/json; charset=utf-8" }, body: { a: 1 } }),
      ),
    ).toEqual({ ok: true, body: '{"a":1}' });
    expect(
      buildForwardBody(
        makeReq({ headers: { "content-type": "application/vnd.api+json" }, body: [1, 2] }),
      ),
    ).toEqual({ ok: true, body: "[1,2]" });
  });

  it("re-encodes flat urlencoded bodies", () => {
    expect(
      buildForwardBody(
        makeReq({
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: { a: "1", b: ["x", "y"] },
        }),
      ),
    ).toEqual({ ok: true, body: "a=1&b=x&b=y" });
  });

  it("refuses nested urlencoded bodies it cannot reproduce", () => {
    expect(
      buildForwardBody(
        makeReq({
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: { a: { nested: "1" } },
        }),
      ),
    ).toEqual({ ok: false });
  });

  it("does not forward multipart/form-data (falls back to monolith)", () => {
    expect(
      buildForwardBody(
        makeReq({
          headers: { "content-type": "multipart/form-data; boundary=----abc" },
          body: {},
        }),
      ),
    ).toEqual({ ok: false });
  });

  it("sends no body when there is no content-type and nothing was parsed", () => {
    expect(buildForwardBody(makeReq({ method: "DELETE", body: {} }))).toEqual({
      ok: true,
      body: undefined,
    });
  });
});
