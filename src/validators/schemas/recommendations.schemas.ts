import { z } from "zod";
import { uuidSchema } from "./common.schemas";

const boundedScoreSchema = z.number().min(0).max(1);

const recommendationContextSchema = z
  .object({
    goals: z.array(z.string().max(200)).max(50).optional(),
    session_history_count: z.number().int().min(0).max(100_000).optional(),
    skill_gaps: z.array(z.string().max(200)).max(50).optional(),
    learner_preferred_price_range: z
      .object({
        min: z.number().min(0).max(1_000_000),
        max: z.number().min(0).max(1_000_000),
      })
      .strict()
      .optional(),
  })
  .strict();

const recommendationScoringSchema = z
  .object({
    skill_match_score: boundedScoreSchema.optional(),
    rating_score: boundedScoreSchema.optional(),
    availability_score: boundedScoreSchema.optional(),
    price_fit_score: boundedScoreSchema.optional(),
    collaborative_score: boundedScoreSchema.optional(),
    total_score: boundedScoreSchema.optional(),
  })
  .strict();

export const recommendationClickSchema = z.object({
  params: z.object({ mentorId: uuidSchema }),
  body: z
    .object({
      position: z.number().int().min(0).max(10).optional(),
      context: recommendationContextSchema.optional(),
      scoring: recommendationScoringSchema.optional(),
    })
    .strict(),
});

export const recommendationDismissSchema = z.object({
  params: z.object({ mentorId: uuidSchema }),
  body: z
    .object({
      reason: z.string().max(500).optional(),
    })
    .strict(),
});
