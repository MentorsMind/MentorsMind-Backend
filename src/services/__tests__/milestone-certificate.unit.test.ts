import { MilestoneCompletionService } from "../milestone-completion.service";
import { certificateGeneratorService } from "../certificate-generator.service";

jest.mock("../certificate-generator.service", () => ({
  certificateGeneratorService: {
    generateMilestoneCertificate: jest.fn(),
    generatePathCertificate: jest.fn(),
  },
}));

describe("MilestoneCompletionService.generateCompletionCertificate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("issues a milestone completion certificate and returns true", async () => {
    (
      certificateGeneratorService.generateMilestoneCertificate as jest.Mock
    ).mockResolvedValue({ id: "cert-1" });

    const ok =
      await MilestoneCompletionService.generateCompletionCertificate(
        "enroll-1",
        "mile-1",
        false,
      );

    expect(ok).toBe(true);
    expect(
      certificateGeneratorService.generateMilestoneCertificate,
    ).toHaveBeenCalledWith("enroll-1", "mile-1");
  });

  it("issues a full-path completion certificate and returns true", async () => {
    (
      certificateGeneratorService.generatePathCertificate as jest.Mock
    ).mockResolvedValue({ id: "cert-2" });

    const ok =
      await MilestoneCompletionService.generateCompletionCertificate(
        "enroll-1",
        "mile-1",
        true,
      );

    expect(ok).toBe(true);
    expect(
      certificateGeneratorService.generatePathCertificate,
    ).toHaveBeenCalledWith("enroll-1");
  });
});
