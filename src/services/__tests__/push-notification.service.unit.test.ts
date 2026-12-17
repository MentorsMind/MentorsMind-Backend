import { PushNotificationService } from "../push-notification.service";
import { PushTokensModel } from "../../models/push-tokens.model";
import pool from "../../config/database";

jest.mock("../../config/env", () => ({
  __esModule: true,
  env: {
    FIREBASE_PROJECT_ID: undefined,
    FIREBASE_PRIVATE_KEY: undefined,
    FIREBASE_CLIENT_EMAIL: undefined,
  },
}));

jest.mock("../../utils/logger.utils", () => ({
  __esModule: true,
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock("../../config/metrics", () => ({
  __esModule: true,
  pushTokenInvalidTotal: { inc: jest.fn() },
  pushNotificationsSentTotal: { inc: jest.fn() },
}));

jest.mock("../../config/database", () => ({
  __esModule: true,
  default: {
    query: jest.fn(),
  },
  pool: {
    query: jest.fn(),
  },
}));

jest.mock("../../models/push-tokens.model", () => ({
  PushTokensModel: {
    getActiveTokensByUserId: jest.fn(),
    updateLastUsed: jest.fn(),
    deleteByToken: jest.fn(),
  },
}));

describe("PushNotificationService (#919)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("sendToUser", () => {
    it("handles missing tokens gracefully", async () => {
      (PushTokensModel.getActiveTokensByUserId as jest.Mock).mockResolvedValue([]);

      const result = await PushNotificationService.sendToUser("user-1", {
        title: "Session Reminder",
        body: "Your session starts in 15 minutes",
        deepLink: "mentorminds://session/123",
      });

      expect(result.success).toBe(false);
      expect(result.successCount).toBe(0);
      expect(result.errors).toContain("No active push tokens found for user");
    });

    it("delivers rich push notification when tokens exist", async () => {
      (PushTokensModel.getActiveTokensByUserId as jest.Mock).mockResolvedValue([
        {
          id: "tok-1",
          user_id: "user-1",
          token: "fcm_token_123",
          device_type: "android",
          is_active: true,
          is_valid: true,
        },
      ]);
      (PushTokensModel.updateLastUsed as jest.Mock).mockResolvedValue(true);

      const result = await PushNotificationService.sendToUser("user-1", {
        title: "New Booking Request",
        body: "Alice requested a 1-hour session",
        deepLink: "mentorminds://bookings/456",
        priority: "high",
        actions: [{ id: "accept", title: "Accept" }, { id: "decline", title: "Decline" }],
      });

      expect(result.success).toBe(true);
      expect(result.successCount).toBe(1);
      expect(PushTokensModel.updateLastUsed).toHaveBeenCalledWith("fcm_token_123");
    });
  });

  describe("delivery IDs (#1639)", () => {
    it("generates UUID-based delivery IDs without Math.random", async () => {
      (PushTokensModel.getActiveTokensByUserId as jest.Mock).mockResolvedValue([
        { id: "tok-1", user_id: "user-1", token: "tok_a", device_type: "ios" },
        { id: "tok-2", user_id: "user-1", token: "tok_b", device_type: "android" },
      ]);
      (PushTokensModel.updateLastUsed as jest.Mock).mockResolvedValue(true);

      const service = PushNotificationService as unknown as {
        recordAnalytics: (record: { id: string }) => void;
      };
      const recordSpy = jest.spyOn(service, "recordAnalytics");
      const randomSpy = jest.spyOn(Math, "random");

      await PushNotificationService.sendToUser("user-1", { title: "Hi", body: "There" });

      const ids = recordSpy.mock.calls.map(([record]) => record.id);
      expect(ids).toHaveLength(2);
      for (const id of ids) {
        expect(id).toMatch(
          /^del_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
        );
      }
      expect(new Set(ids).size).toBe(ids.length);
      expect(randomSpy).not.toHaveBeenCalled();

      recordSpy.mockRestore();
      randomSpy.mockRestore();
    });
  });

  describe("sendToSegment and Analytics", () => {
    it("resolves segment filters and sends notifications", async () => {
      (pool.query as jest.Mock)
        .mockResolvedValueOnce({
          rows: [{ id: "user-1" }, { id: "user-2" }],
        })
        .mockResolvedValueOnce({
          rows: [
            { id: "tok-1", user_id: "user-1", token: "tok_1", device_type: "ios" },
            { id: "tok-2", user_id: "user-2", token: "tok_2", device_type: "android" },
          ],
        });

      const result = await PushNotificationService.sendToSegment(
        { role: "mentor", tier: "gold" },
        { title: "Mentor Update", body: "Check new student inquiries" }
      );

      expect(result.targetUsersCount).toBe(2);
      expect(result.successCount).toBe(2);
    });

    it("computes delivery and open rate analytics", () => {
      PushNotificationService.recordNotificationOpened("test_notif_1", "user-1");
      const analytics = PushNotificationService.getAnalytics();

      expect(analytics).toBeDefined();
      expect(typeof analytics.totalSent).toBe("number");
      expect(typeof analytics.deliveryRatePercent).toBe("number");
      expect(typeof analytics.openRatePercent).toBe("number");
    });
  });
});
