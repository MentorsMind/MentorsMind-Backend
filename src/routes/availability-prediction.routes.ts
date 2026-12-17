import { Router } from "express";
import { AvailabilityPredictionController } from "../controllers/availability-prediction.controller";
import { authenticate } from "../middleware/auth.middleware";
import { validate } from "../middleware/validation.middleware";
import { mentorIdParamSchema } from "../validators/schemas/availability-prediction.schemas";

const router = Router();

router.get(
  "/mentors/:mentorId/availability/predictions",
  validate(mentorIdParamSchema),
  AvailabilityPredictionController.getPredictions,
);
router.get(
  "/mentors/:mentorId/availability/demand",
  validate(mentorIdParamSchema),
  AvailabilityPredictionController.getDemandForecast,
);

/**
 * POST /mentors/:mentorId/waitlist
 * Requires authentication. The caller's userId is derived from req.user.
 */
router.post(
  "/mentors/:mentorId/waitlist",
  authenticate,
  validate(mentorIdParamSchema),
  AvailabilityPredictionController.addToWaitlist,
);

/**
 * GET /mentors/:mentorId/waitlist
 * Restricted to the mentor themselves or an admin.
 * The access check is enforced in the controller.
 */
router.get(
  "/mentors/:mentorId/waitlist",
  authenticate,
  validate(mentorIdParamSchema),
  AvailabilityPredictionController.getWaitlist,
);

export default router;
