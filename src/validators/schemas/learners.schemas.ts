import { z } from 'zod';

export const learnerRouteParamsSchema = z.object({
  params: z.object({}).strict(),
});
