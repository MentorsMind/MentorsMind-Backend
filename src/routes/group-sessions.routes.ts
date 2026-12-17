import { Response, Router } from "express";
import {
  authenticate,
  AuthenticatedRequest,
} from "../middleware/auth.middleware";
import { requireRole } from "../middleware/rbac.middleware";
import { GroupSessionsService } from "../services/group-sessions.service";
import { asyncHandler } from "../utils/asyncHandler.utils";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  requireRole("mentor"),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await GroupSessionsService.createGroupSession({
      ...req.body,
      mentorId: req.user!.id,
      scheduledAt: new Date(req.body.scheduledAt),
    });

    res.status(201).json({ success: true, data: result });
  }),
);

router.get(
  "/",
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const limit = parseInt(req.query.limit as string, 10) || 20;
    const offset = parseInt(req.query.offset as string, 10) || 0;
    const sessions = await GroupSessionsService.getUserGroupSessions(
      req.user!.id,
      limit,
      offset,
    );

    res.json({ success: true, data: sessions });
  }),
);

router.get(
  "/metrics",
  requireRole("mentor"),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const days = parseInt(req.query.days as string, 10) || 30;
    const metrics = await GroupSessionsService.getMentorGroupMetrics(
      req.user!.id,
      days,
    );

    res.json({ success: true, data: metrics });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await GroupSessionsService.getGroupSessionDetails(
      req.params.id,
    );
    if (!result) {
      res.status(404).json({ success: false, error: "Group session not found" });
      return;
    }

    res.json({ success: true, data: result });
  }),
);

router.post(
  "/:id/confirm",
  requireRole("mentor"),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await GroupSessionsService.confirmGroupSession(
      req.params.id,
      req.user!.id,
    );

    res.json({ success: true, data: result });
  }),
);

router.post(
  "/:id/join",
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await GroupSessionsService.joinGroupSession(
      req.params.id,
      req.user!.id,
    );

    res.json({ success: true, data: result });
  }),
);

router.delete(
  "/:id/leave",
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await GroupSessionsService.leaveGroupSession(req.params.id, req.user!.id);
    res.json({ success: true });
  }),
);

router.delete(
  "/:id/cancel",
  requireRole("mentor"),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await GroupSessionsService.cancelGroupSession(
      req.params.id,
      req.user!.id,
      req.body.reason,
    );
    res.json({ success: true });
  }),
);

router.post(
  "/:id/process-payments",
  requireRole("admin"),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await GroupSessionsService.processPaymentSplits(
      req.params.id,
    );
    res.json({ success: true, data: result });
  }),
);

export default router;
