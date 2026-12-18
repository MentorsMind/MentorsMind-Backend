import { Router } from "express";
import { ResponseUtil } from "../utils/response.utils";
import cdnRoutes from "./cdn.routes";
import assessmentRoutes from "./assessment.routes";
import authRoutes from "./auth.routes";
import loyaltyRoutes from "./loyalty.routes";
import platformHealthRoutes from "./platform-health.routes";
import mentorMatchingV2Routes from "./mentor-matching-v2.routes";
import usersRoutes, { accountRouter } from "./users.routes";
import recommendationsRoutes from "./recommendations.routes";
import exportRoutes from "./export.routes";
import adminRoutes from "./admin.routes";
import adminBulkRoutes from "./admin-bulk.routes";
import moderationRoutes from "./moderation.routes";
import userModerationRoutes from "./user-moderation.routes";
import bookingsRoutes from "./bookings.routes";
import smartSchedulingRoutes from "./smart-scheduling.routes";
import timezoneRoutes from "./timezone.routes";
import mentorsRoutes from "./mentors.routes";
import paymentsRoutes from "./payments.routes";
import reviewsRoutes from "./reviews.routes";
import conversationsRoutes from "./conversations.routes";
import messageSearchRoutes from "./messageSearch.routes";
import integrationsRoutes from "./integrations.routes";
import consentRoutes from "./consent.routes";
import transcriptionSearchRoutes from "./transcriptionSearch.routes";
import transcriptionRoutes from "./transcription.routes";
import emailWebhookRoutes from "./emailWebhook.routes";
import sessionRecordingRoutes from "./session-recording.routes";
import subscriptionRoutes from "./subscriptions.routes";
import taxRoutes from "./tax.routes";
import oracleRoutes from "./oracle.routes";
import vestingRoutes from "./vesting.routes";
import stakingRoutes from "./staking.routes";
import { BookingsService } from "../services/bookings.service";
import { notificationCleanupService } from "../services/notification-cleanup.service";
import {
  CURRENT_VERSION,
  SUPPORTED_VERSIONS,
} from "../config/api-versions.config";
import { asyncHandler } from "../utils/asyncHandler.utils";
import { HealthController } from "../controllers/health.controller";
import sessionFeedbackRoutes from "./session-feedback.routes";
import sessionSummaryRoutes from "./session-summary.routes";
import featureFlagRoutes from "./feature-flag.routes";
import calendarSyncRoutes from "./calendar-sync.routes";
import calendarRoutes from "./calendar.routes";
import developerRoutes from "./developer.routes";
import { logger } from "../utils/logger.utils";
import { JwksController } from "../controllers/jwks.controller";
import { metricsRegistry } from "../config/metrics";
import { monitoringConfig } from "../config/monitoring.config";
import adminAuditRoutes from "./admin/audit-logs.routes";
import hsmAdminRoutes from "./admin/hsm.routes";
import collaborativeLearningRoutes from "./collaborative-learning.routes";
import adaptiveAuthRoutes from "./adaptive-auth.routes";

const router = Router();

// Service initialization (async, non-blocking)
// Note: These services no longer create tables at runtime.
// Table schema is managed exclusively by migration files.
BookingsService.initialize().catch((err: unknown) => {
  logger.error("Failed to initialize bookings service:", { err });
});

// Initialize notification cleanup service (async, don't block)
notificationCleanupService.initialize().catch((err: unknown) => {
  logger.error("Failed to initialize notification cleanup service:", { err });
});

// Mount route modules
router.use("/assessments", assessmentRoutes);
router.use("/loyalty", loyaltyRoutes);
router.use("/platform-health", platformHealthRoutes);
router.use("/mentor-matching", mentorMatchingV2Routes);
router.use("/auth", authRoutes);
router.use("/cdn", cdnRoutes);
router.use("/users", usersRoutes);
router.use("/account", accountRouter);
router.use("/recommendations", recommendationsRoutes);
router.use("/admin", adminRoutes);
router.use("/admin/bulk", adminBulkRoutes);
router.use("/admin/moderation", moderationRoutes);
router.use("/bookings", smartSchedulingRoutes);
router.use("/user/moderation", userModerationRoutes);
router.use("/moderation", userModerationRoutes);
router.use("/bookings", bookingsRoutes);
router.use("/timezones", timezoneRoutes);
router.use("/mentors", mentorsRoutes);
router.use("/payments", paymentsRoutes);
router.use("/reviews", reviewsRoutes);
router.use("/conversations", conversationsRoutes);
router.use("/messages", messageSearchRoutes);
router.use("/integrations", integrationsRoutes);
router.use("/consent", consentRoutes);
router.use("/bookings/:id/transcription", transcriptionRoutes);
router.use("/transcriptions", transcriptionSearchRoutes);
router.use("/webhooks/email", emailWebhookRoutes);
router.use("/recordings", sessionRecordingRoutes);
router.use("/summaries", sessionSummaryRoutes);
router.use("/feedback", sessionFeedbackRoutes);
router.use("/feature-flags", featureFlagRoutes);
router.use("/calendar/sync", calendarSyncRoutes);
router.use("/calendar", calendarRoutes);
router.use("/developer", developerRoutes);
router.use("/subscriptions", subscriptionRoutes);
router.use("/tax", taxRoutes);
router.use("/oracle", oracleRoutes);
router.use("/staking", stakingRoutes);
router.use("/admin/audit-logs", adminAuditRoutes);
router.use("/admin/hsm", hsmAdminRoutes);
router.use("/collaborative-learning", collaborativeLearningRoutes);
router.use("/adaptive-auth", adaptiveAuthRoutes);
router.use("/", exportRoutes);

// JWKS public endpoint — no auth required
router.get("/.well-known/jwks.json", asyncHandler(JwksController.getJwks));

// ── Root info ────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /:
 *   get:
 *     summary: API version info
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: API info
 */
router.get("/", (_req, res) => {
  ResponseUtil.success(
    res,
    {
      version: CURRENT_VERSION,
      supportedVersions: SUPPORTED_VERSIONS,
      name: "MentorMinds Stellar API",
      description: "Backend API for MentorMinds platform",
      endpoints: {
        health: "/health",
        auth: "/api/v1/auth",
        users: "/api/v1/users",
        bookings: "/api/v1/bookings",
      },
      documentation: "/api/v1/docs",
    },
    "Welcome to MentorMinds API",
  );
});

// ── Health ───────────────────────────────────────────────────────────────────
// Health routes moved to app.ts for global accessibility
router.get("/health/live", HealthController.getLive);
router.get("/health/ready", HealthController.getReady);
router.get("/health", (_req, res) => res.redirect("/health/ready"));

// ── Metrics ──────────────────────────────────────────────────────────────────
const metricsEndpoint = monitoringConfig.prometheus.endpoint || "/metrics";
router.get(metricsEndpoint, async (_req, res) => {
  try {
    const output = await metricsRegistry.metrics();
    res.setHeader("Content-Type", metricsRegistry.contentType);
    res.send(output);
  } catch {
    res.status(500).send("Error collecting metrics");
  }
});

export default router;
