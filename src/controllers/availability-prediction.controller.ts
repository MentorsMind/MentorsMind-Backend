import { Response } from "express";
import { AuthenticatedRequest } from "../types/auth.types";
import { AvailabilityPredictionService } from "../services/availability-prediction.service";

export class AvailabilityPredictionController {
  static async getPredictions(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    const { mentorId } = req.params as Record<string, string>;
    const daysAhead = parseInt(req.query.daysAhead as string) || 14;
    const prediction = await AvailabilityPredictionService.predictAvailability(
      mentorId,
      daysAhead,
    );
    res.json({ success: true, data: prediction });
  }

  static async getDemandForecast(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    const { mentorId } = req.params as Record<string, string>;
    const forecast =
      await AvailabilityPredictionService.getDemandForecast(mentorId);
    res.json({ success: true, data: forecast });
  }

  static async addToWaitlist(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    const { mentorId } = req.params as Record<string, string>;

    // userId must come from the authenticated session, not client-supplied body
    const userId = req.user!.id ?? req.user!.userId;
    if (!userId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    const { preferredSlot } = req.body;
    const entry = await AvailabilityPredictionService.addToWaitlist(
      mentorId,
      userId,
      new Date(preferredSlot),
    );
    res.status(201).json({ success: true, data: entry });
  }

  static async getWaitlist(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    const { mentorId } = req.params as Record<string, string>;

    const requesterId = req.user!.id ?? req.user!.userId;
    const role = req.user!.role;

    // Only the mentor themselves or an admin may read the waitlist
    const isMentor = requesterId === mentorId;
    const isAdmin = role === "admin" || role === "super_admin";

    if (!isMentor && !isAdmin) {
      res.status(403).json({ success: false, message: "Forbidden" });
      return;
    }

    const waitlist =
      await AvailabilityPredictionService.getWaitlist(mentorId);
    res.json({ success: true, data: waitlist });
  }
}
