import { StudentDashboardService } from "../student-dashboard.service";
import { AchievementService } from "../achievement.service";

jest.mock("../achievement.service", () => ({
  AchievementService: {
    getUserAchievements: jest.fn(),
  },
}));

describe("StudentDashboardService.getStudentAchievements", () => {
  it("delegates to AchievementService and maps earned badges", async () => {
    (AchievementService.getUserAchievements as jest.Mock).mockResolvedValue([
      {
        id: "ach-1",
        name: "First Milestone",
        description: "Completed first milestone",
        icon: "trophy",
        category: "learning",
        unlockedAt: "2026-12-01T00:00:00.000Z",
      },
    ]);

    const achievements =
      await StudentDashboardService.getStudentAchievements("student-1");

    expect(AchievementService.getUserAchievements).toHaveBeenCalledWith(
      "student-1",
    );
    expect(achievements).toHaveLength(1);
    expect(achievements[0]).toMatchObject({
      id: "ach-1",
      type: "milestone_completed",
      title: "First Milestone",
      earnedAt: "2026-12-01T00:00:00.000Z",
    });
  });
});
