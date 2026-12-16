jest.mock("../../utils/logger.utils", () => ({
  __esModule: true,
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  Logger: jest.fn(),
}));

import { SentimentAnalysisService } from "../sentiment-analysis.service";

describe("SentimentAnalysisService.analyzeEmotion (#1637)", () => {
  const service = new SentimentAnalysisService();

  it("is deterministic for the same input", async () => {
    const text = "I am so happy and excited about this, wow!";
    const first = await service.analyzeEmotion(text);
    const second = await service.analyzeEmotion(text);
    expect(second).toEqual(first);
  });

  it("does not use Math.random", async () => {
    const spy = jest.spyOn(Math, "random");
    await service.analyzeEmotion("I am angry and frustrated");
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("scores keyword matches and picks the dominant emotion", async () => {
    const result = await service.analyzeEmotion("I am really angry, furious and annoyed today");
    expect(result.anger).toBeGreaterThan(0);
    expect(result.joy).toBe(0);
    expect(result.dominant).toBe("anger");
  });

  it("returns neutral with zero scores when no emotion keywords match", async () => {
    const result = await service.analyzeEmotion("The meeting starts at noon");
    expect(result).toEqual({
      joy: 0,
      anger: 0,
      sadness: 0,
      fear: 0,
      surprise: 0,
      dominant: "neutral",
    });
  });

  it("handles empty text without NaN", async () => {
    const result = await service.analyzeEmotion("");
    expect(result.dominant).toBe("neutral");
    expect(Number.isNaN(result.joy)).toBe(false);
    const sentiment = await service.analyzeSentiment("");
    expect(sentiment.overall).toBe("neutral");
    expect(Number.isNaN(sentiment.positive)).toBe(false);
  });
});
