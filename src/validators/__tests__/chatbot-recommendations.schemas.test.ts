import { chatbotRequestSchema } from "../schemas/chatbot.schemas";
import {
  recommendationClickSchema,
  recommendationDismissSchema,
} from "../schemas/recommendations.schemas";

const mentorId = "550e8400-e29b-41d4-a716-446655440000";

describe("chatbotRequestSchema", () => {
  it("accepts bounded chatbot input", () => {
    expect(
      chatbotRequestSchema.safeParse({
        body: { message: "Help me book a session" },
      }).success,
    ).toBe(true);
  });

  it("rejects oversized prompts and unbounded extra fields", () => {
    expect(
      chatbotRequestSchema.safeParse({
        body: { message: "a".repeat(10_001) },
      }).success,
    ).toBe(false);
    expect(
      chatbotRequestSchema.safeParse({
        body: { message: "Help", unbounded: "x".repeat(10_001) },
      }).success,
    ).toBe(false);
  });
});

describe("recommendation POST schemas", () => {
  it("accepts bounded click payloads and rejects oversized context", () => {
    expect(
      recommendationClickSchema.safeParse({
        params: { mentorId },
        body: { position: 3, context: { goals: ["career planning"] } },
      }).success,
    ).toBe(true);
    expect(
      recommendationClickSchema.safeParse({
        params: { mentorId },
        body: { context: { goals: ["x".repeat(201)] } },
      }).success,
    ).toBe(false);
  });

  it("bounds dismissal reasons and validates mentor IDs", () => {
    expect(
      recommendationDismissSchema.safeParse({
        params: { mentorId },
        body: { reason: "Not a good match" },
      }).success,
    ).toBe(true);
    expect(
      recommendationDismissSchema.safeParse({
        params: { mentorId: "not-a-uuid" },
        body: { reason: "x".repeat(501) },
      }).success,
    ).toBe(false);
  });
});
