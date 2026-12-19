/**
 * Sunset Exemption Routes
 *
 * Admin endpoints for granting, listing and revoking sunset exemptions
 * (users allowed past a version's sunsetAt date).
 *
 * Mounted at /admin/sunset-exemptions (unversioned on purpose — exemption
 * management must stay reachable even after versions are sunsetted).
 */

import { Router } from "express";
import { SunsetExemptionsController } from "../../controllers/sunset-exemptions.controller";
import { validate } from "../../middleware/validation.middleware";
import {
  grantSunsetExemptionSchema,
  listSunsetExemptionsSchema,
  revokeSunsetExemptionSchema,
} from "../../validators/schemas/admin.schemas";

const router = Router();

router.get(
  "/",
  validate(listSunsetExemptionsSchema, 422),
  SunsetExemptionsController.list,
);
router.post(
  "/",
  validate(grantSunsetExemptionSchema, 422),
  SunsetExemptionsController.grant,
);
router.delete(
  "/:userId/:apiVersion",
  validate(revokeSunsetExemptionSchema, 422),
  SunsetExemptionsController.revoke,
);

export default router;
