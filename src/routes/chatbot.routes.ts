import { Router } from "express";
import { ChatbotController } from "../controllers/chatbot.controller";
import { authenticate } from "../middleware/auth.middleware";
import { withFeatureFlags } from "../middleware/feature-flag.middleware";
import { validate } from "../middleware/validation.middleware";
import { asyncHandler } from "../utils/asyncHandler.utils";
import { chatbotRequestSchema } from "../validators/schemas/chatbot.schemas";

const router = Router();

router.use(authenticate);
router.use(withFeatureFlags(["chatbot"]));

router.post("/", validate(chatbotRequestSchema), asyncHandler(ChatbotController.chat));
router.get("/history", asyncHandler(ChatbotController.history));
router.delete("/history", asyncHandler(ChatbotController.clearHistory));
router.get("/analytics", asyncHandler(ChatbotController.analytics));

export default router;

