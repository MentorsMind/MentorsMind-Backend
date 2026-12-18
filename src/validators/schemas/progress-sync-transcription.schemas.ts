import { z } from "zod";

export const updateEnrollmentStatusSchema = z.object({
  params: z.object({
    enrollmentId: z.string().uuid(),
  }),
  body: z.object({
    status: z.enum(["active", "paused", "completed", "cancelled"]),
    reason: z.string().max(1000).optional(),
  }),
});

export const completeMilestoneSchema = z.object({
  params: z.object({
    enrollmentId: z.string().uuid(),
    milestoneId: z.string().uuid(),
  }),
  body: z
    .object({
      completionData: z.record(z.string(), z.unknown()).optional(),
      notes: z.string().max(2000).optional(),
    })
    .optional(),
});

export const updateMilestoneProgressSchema = z.object({
  params: z.object({
    enrollmentId: z.string().uuid(),
    milestoneId: z.string().uuid(),
  }),
  body: z.object({
    progress: z.number().min(0).max(100),
    timeSpentMinutes: z.number().int().min(0).optional(),
  }),
});

export const syncBatchSchema = z.object({
  body: z.object({
    cursor: z.string().optional(),
    changes: z.array(z.record(z.string(), z.unknown())).max(500).optional(),
  }),
});

export const triggerTranscriptionSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    mediaS3Key: z.string().trim().min(1).max(1024),
  }),
});
