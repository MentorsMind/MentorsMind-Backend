import { Request, Response } from "express";
import { chatbotService, UserProfile } from "../services/chatbot.service";
import { createError } from "../middleware/errorHandler";
import { ErrorCode } from "../errors/error-codes";
import { chatbotRequestSchema } from "../validators/schemas/chatbot.schemas";

export const ChatbotController = {
  async chat(req: Request, res: Response): Promise<void> {
    const userId = req.user?.id;
    if (!userId) {
      throw createError(ErrorCode.AUTH_REQUIRED, 401);
    }

    const body = chatbotRequestSchema.shape.body.parse(req.body);
    const userProfile: UserProfile = {
      id: userId,
      name: body.userProfile?.name || req.user?.email || "User",
      role: body.userProfile?.role || (req.user?.role === "mentor" ? "mentor" : "mentee"),
      language: body.userProfile?.language,
    };

    const message = await chatbotService.chat(userId, body.message, userProfile);
    res.status(201).json({
      success: true,
      data: message,
    });
  },

  async history(req: Request, res: Response): Promise<void> {
    const userId = req.user?.id;
    if (!userId) {
      throw createError(ErrorCode.AUTH_REQUIRED, 401);
    }

    const limit = Math.min(Number(req.query.limit || 100), 100);
    const history = await chatbotService.getHistory(userId, limit);
    res.json({
      success: true,
      data: history,
    });
  },

  async clearHistory(req: Request, res: Response): Promise<void> {
    const userId = req.user?.id;
    if (!userId) {
      throw createError(ErrorCode.AUTH_REQUIRED, 401);
    }

    await chatbotService.clearHistory(userId);
    res.json({
      success: true,
      message: "Chatbot history cleared",
    });
  },

  async analytics(_req: Request, res: Response): Promise<void> {
    const analytics = await chatbotService.getAnalytics();
    res.json({
      success: true,
      data: analytics,
    });
  },
};

