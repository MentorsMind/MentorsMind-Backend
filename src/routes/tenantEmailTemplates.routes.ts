import { Router } from "express";
import { TenantEmailTemplatesController } from "../controllers/tenant-email-templates.controller";
import { authenticate } from "../middleware/auth.middleware";
import { requireAdmin } from "../middleware/admin-auth.middleware";
import { validate } from "../middleware/validation.middleware";
import {
  previewTenantEmailTemplateSchema,
  rollbackTenantEmailTemplateSchema,
  upsertTenantEmailTemplateSchema,
} from "../validators/schemas/tenant-email-export.schemas";

const router = Router();

// Admin endpoints for managing tenant email templates
router.post(
  "/",
  authenticate as any,
  requireAdmin as any,
  validate(upsertTenantEmailTemplateSchema),
  TenantEmailTemplatesController.createOrUpdate,
);
router.get(
  "/",
  authenticate as any,
  requireAdmin as any,
  TenantEmailTemplatesController.list,
);
router.post(
  "/:name/preview",
  authenticate as any,
  requireAdmin as any,
  validate(previewTenantEmailTemplateSchema),
  TenantEmailTemplatesController.preview,
);
router.post(
  "/:name/rollback",
  authenticate as any,
  requireAdmin as any,
  validate(rollbackTenantEmailTemplateSchema),
  TenantEmailTemplatesController.rollback,
);

export default router;
