import express, { Application } from "express";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import config from "./config";
import { corsMiddleware } from "./middleware/cors.middleware";
import {
  securityMiddleware,
  sanitizeInput,
} from "./middleware/security.middleware";
import { tracingMiddleware } from "./middleware/tracing.middleware";
import { requestLoggerMiddleware } from "./middleware/request-logger.middleware";
import { requestTimeoutMiddleware } from "./middleware/request-timeout.middleware";
import { distributedGeneralLimiter } from "./middleware/distributed-rate-limit.middleware";
import { smartCdnHeaders } from "./middleware/smart-cdn-headers.middleware";
import { elkLoggingMiddleware } from "./middleware/elk-logging.middleware";
import { queryPerformanceMiddleware } from "./middleware/query-performance.middleware";
import "./middleware/queryLogger";
import { dbHealthMiddleware } from "./middleware/db-health.middleware";
import { dbCircuitBreakerMiddleware } from "./middleware/db-circuit-breaker.middleware";
import { ConnectionMonitorMiddleware } from "./middleware/connection-monitor.middleware";
import { errorHandler } from "./middleware/errorHandler";
import { notFoundHandler } from "./middleware/notFoundHandler";
import { swaggerOptions } from "./config/swagger";
import { blocklistMiddleware } from "./middleware/ipFilter.middleware";
import { i18nMiddleware } from "./middleware/i18n.middleware";
import routes from "./routes";
import v1Router from "./routes/v1";
import v2Router from "./routes/v2";
import HealthService from "./services/health.service";
import { AnalyticsService } from "./services/analytics.service";
import { AdvancedCacheService } from "./services/advanced-cache.service";
import { metricsMiddleware } from "./middleware/metrics.middleware";
import { versioningMiddleware } from "./middleware/versioning.middleware";
import {
  CURRENT_VERSION,
  API_VERSIONS,
  SUPPORTED_VERSIONS,
} from "./config/api-versions.config";
import { logger } from "./utils/logger.utils";
import { initializeI18n } from "./config/i18n.config";
import { tenantMiddleware } from "./middleware/tenant.middleware";
import { requireJsonContentType } from "./middleware/content-type.middleware";
import {
  memoryDashboardHandler,
  memoryMonitorMiddleware,
  startMemoryMonitoring,
} from "./middleware/memory-monitor.middleware";
import { createRegionMiddleware } from "./middleware/region-routing.middleware";

const app: Application = express();
const { apiVersion } = config.server;
const resolvedApiVersion = apiVersion || CURRENT_VERSION;
const connectionMonitor = new ConnectionMonitorMiddleware();

// Disable X-Powered-By header to prevent technology stack disclosure
// This mitigates information disclosure vulnerabilities
app.disable("x-powered-by");

// Initialize i18n
initializeI18n().catch((err) => {
  logger.error("Failed to initialize i18n", { error: err });
});

// Tracing middleware must be first for all downstream components
app.use(tracingMiddleware);
app.use(blocklistMiddleware);

// DB pool health & circuit breaker
app.use(dbCircuitBreakerMiddleware);
app.use(dbHealthMiddleware as any);

// Security middleware
app.use(securityMiddleware);
app.use(corsMiddleware);
app.use(requestLoggerMiddleware);
app.use(requestTimeoutMiddleware());
app.use(memoryMonitorMiddleware());
startMemoryMonitoring();
if (process.env.ELK_ENABLED === "true") {
  app.use(elkLoggingMiddleware());
}
app.use(connectionMonitor.monitor());
app.use(queryPerformanceMiddleware());

// i18n middleware (after request logger, before other middleware)
app.use(i18nMiddleware);

// Tenant resolution middleware (resolves tenant from hostname)
app.use(tenantMiddleware as any);

// Region-aware routing (enabled only for multi-region deployments)
if (process.env.MULTI_REGION_ENABLED === "true") {
  app.use(createRegionMiddleware());
}

// Content-Type validation for POST/PUT/PATCH — must run before the body
// parsers so it can inspect the raw header rather than the parsed body.
app.use(requireJsonContentType);

// Body parsing
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

app.use(sanitizeInput);
app.use(smartCdnHeaders());
app.use(distributedGeneralLimiter);
app.use(metricsMiddleware);
app.use(versioningMiddleware);
app.set("trust proxy", 1);

// GraphQL endpoint — POST /api/graphql.
// The endpoint itself is mounted by initializeGraphQL(app) (called from
// src/server.ts → src/graphql/server.ts via Apollo's expressMiddleware), but
// the Swagger/OpenAPI entry is declared here so it is discoverable alongside
// the rest of the API documentation (issue #1078).
/**
 * @swagger
 * /api/graphql:
 *   post:
 *     summary: Execute a GraphQL query or mutation
 *     description: |
 *       Single-endpoint GraphQL interface for the MentorMinds API.
 *
 *       Send a JSON body containing a `query` document (optionally with
 *       `variables` and `operationName`). Authentication uses the same
 *       `Authorization: Bearer <access_token>` header as the REST API.
 *
 *       **Exploring the schema:** outside production the Apollo GraphQL
 *       Playground is served at this path (open `GET /api/graphql` in a
 *       browser) and schema introspection is enabled, so you can discover
 *       every available query, mutation, and type directly from the endpoint.
 *     tags: [GraphQL]
 *     security:
 *       - bearerAuth: []
 *     servers:
 *       - url: /
 *         description: GraphQL is mounted at /api/graphql (outside the /api/v1 prefix)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - query
 *             properties:
 *               query:
 *                 type: string
 *                 description: GraphQL query or mutation document
 *                 example: "{ me { id email } }"
 *               variables:
 *                 type: object
 *                 additionalProperties: true
 *                 description: Values for variables declared in the query document
 *               operationName:
 *                 type: string
 *                 description: Operation name when the document contains multiple operations
 *     responses:
 *       '200':
 *         description: |
 *           Generic GraphQL execution result — `data` is present on success,
 *           `errors` is present when validation or execution fails.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   nullable: true
 *                   description: Query/mutation result
 *                 errors:
 *                   type: array
 *                   description: Execution or validation errors
 *                   items:
 *                     type: object
 *       '400':
 *         description: Malformed GraphQL request
 *       '401':
 *         description: Missing or invalid bearer token
 *       '429':
 *         description: Rate limit exceeded
 */

// Swagger docs (served on the current default version)
const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use(
  `/api/${resolvedApiVersion}/docs`,
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customCss: ".swagger-ui .topbar { display: none }",
    customSiteTitle: "MentorMinds API Documentation",
    swaggerOptions: { persistAuthorization: true },
  }),
);
app.get(`/api/${resolvedApiVersion}/docs/spec.json`, (_req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.send(swaggerSpec);
});

// Initialize health service
HealthService.initialize().catch((err) => {
  logger.error("HealthService initialization failed", { error: err });
});

// Initialize analytics service
AnalyticsService.initialize().catch((err) => {
  logger.error("AnalyticsService initialization failed", { error: err });
});

// Initialize advanced cache service
const logAdvancedCacheInitializationError = (err: unknown) => {
  logger.error("AdvancedCacheService initialization failed", { error: err });
};

try {
  AdvancedCacheService.initialize().catch(logAdvancedCacheInitializationError);
} catch (err) {
  logAdvancedCacheInitializationError(err);
}

import { ApiVersionsController } from "./controllers/api-versions.controller";

// ─── GET /api/versions ────────────────────────────────────────────────────────
// Meta-endpoint: discover API versions, deprecation timelines, migration guides
// No authentication required; publicly cacheable
app.get("/api/versions", (req: any, res: any) => ApiVersionsController.getVersions(req, res));

// ─── API Gateway (opt-in via GATEWAY_ENABLED) ────────────────────────────────
// Service-discovery context is always attached (cheap, additive); the routing /
// rate-limiting / load-balancing proxy only engages when the gateway is enabled
// and a request path matches a registered service prefix.
import { getApiGateway, gatewayRoutes, gatewayConfig } from "./gateway";
import { serviceDiscoveryMiddleware } from "./middleware/service-discovery.middleware";

app.use("/api/v1/gateway", gatewayRoutes);
app.use(serviceDiscoveryMiddleware());
if (gatewayConfig.enabled) {
  app.use(getApiGateway().middleware());
  getApiGateway().start();
  logger.info("API gateway proxy enabled");
}

// ─── Versioned API routes ─────────────────────────────────────────────────────
// v1 — stable, always active
app.use("/api/v1", v1Router);

// v2 — mounted only when marked active in api-versions.config.ts
if (API_VERSIONS.v2?.active) {
  app.use("/api/v2", v2Router);
}

// Legacy mount: honours the API_VERSION env var (defaults to v1)
// Kept for backwards compatibility with deployments that set API_VERSION=v1
if (resolvedApiVersion !== "v1" && resolvedApiVersion !== "v2") {
  app.use(`/api/${resolvedApiVersion}`, routes);
}

import { HealthController } from "./controllers/health.controller";
import { requireAdmin } from "./middleware/admin-auth.middleware";
import { authenticate } from "./middleware/auth.middleware";
import { registerMetricsRoute } from "./middleware/metrics.middleware";

// ─── Health Routes ───────────────────────────────────────────────────────────
app.get("/health/live", HealthController.getLive);
app.get("/health/ready", HealthController.getReady);
app.get(
  "/health/detailed",
  authenticate as any,
  requireAdmin as any,
  HealthController.getDetailed,
);
app.get(
  "/admin/memory",
  authenticate as any,
  requireAdmin as any,
  memoryDashboardHandler,
);
app.get("/health", (_req, res) => res.redirect("/health/ready"));

// ─── DID Document ────────────────────────────────────────────────────────────
import { CredentialsController } from "./controllers/credentials.controller";
app.get("/.well-known/did.json", CredentialsController.getDidDocument);
app.get("/did/credentials/:credentialId/status", CredentialsController.getCredentialStatus);

// ─── Sunset Exemptions (admin, unversioned so it survives version sunsets) ───
import sunsetExemptionsRouter from "./routes/admin/sunset-exemptions.routes";
app.use(
  "/admin/sunset-exemptions",
  authenticate as any,
  requireAdmin as any,
  sunsetExemptionsRouter,
);

// ─── Metrics Route ───────────────────────────────────────────────────────────
registerMetricsRoute(app);

// ─── Root info ────────────────────────────────────────────────────────────────
app.get("/", (_req, res) => {
  res.json({
    status: "success",
    message: "MentorMinds Stellar API",
    currentVersion: CURRENT_VERSION,
    supportedVersions: SUPPORTED_VERSIONS,
    documentation: `/api/${CURRENT_VERSION}/docs`,
    versions: "/api/versions",
    health: "/health/ready",
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
