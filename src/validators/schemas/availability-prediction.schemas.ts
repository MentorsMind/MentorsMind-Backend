import { z } from 'zod';
import { uuidSchema } from './common.schemas';

/** Validates the :mentorId route parameter for availability-prediction routes */
export const mentorIdParamSchema = z.object({
  params: z.object({
    mentorId: uuidSchema,
  }),
});
