import { z } from "zod";

export const chatbotRequestSchema = z.object({
  body: z
    .object({
      message: z.string().min(1).max(10_000),
      userProfile: z
        .object({
          name: z.string().max(100).optional(),
          role: z.enum(["mentor", "mentee"]).optional(),
          language: z.string().max(50).optional(),
        })
        .strict()
        .optional(),
    })
    .strict(),
});
