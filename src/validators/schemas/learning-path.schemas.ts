import { z } from "zod";

export const pathIdParamSchema = z.object({
  params: z.object({
    pathId: z.string().uuid(),
  }),
});

export const createLearningPathSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(255),
    description: z.string().max(5000).optional(),
    estimatedDurationHours: z.number().int().min(1),
    difficultyLevel: z.enum(["beginner", "intermediate", "advanced", "expert"]),
    totalPrice: z.number().min(0).optional(),
    pricingModel: z.enum(["total", "milestone", "subscription"]).optional(),
    currency: z.string().trim().min(1).max(16).optional(),
    tags: z.array(z.string().trim().min(1)).optional(),
    milestones: z.array(z.record(z.string(), z.unknown())).min(1),
  }),
});

export const updateLearningPathSchema = z.object({
  params: z.object({
    pathId: z.string().uuid(),
  }),
  body: z.object({
    title: z.string().trim().min(1).max(255).optional(),
    description: z.string().max(5000).optional(),
    estimatedDurationHours: z.number().int().min(1).optional(),
    difficultyLevel: z.enum(["beginner", "intermediate", "advanced", "expert"]).optional(),
    totalPrice: z.number().min(0).optional(),
    pricingModel: z.enum(["total", "milestone", "subscription"]).optional(),
    currency: z.string().trim().min(1).max(16).optional(),
    tags: z.array(z.string().trim().min(1)).optional(),
  }),
});

export const addPrerequisiteSchema = z.object({
  params: z.object({
    pathId: z.string().uuid(),
  }),
  body: z.object({
    prerequisitePathId: z.string().uuid().optional(),
    prerequisiteId: z.string().uuid().optional(),
  }),
});
