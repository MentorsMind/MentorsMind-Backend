import { z } from 'zod';
import { uuidSchema } from './common.schemas';

const apiKeyScopeSchema = z.enum([
    'bookings:read',
    'bookings:write',
    'sessions:read',
    'users:read',
    'mentors:read',
    'payments:read',
    'reviews:read',
    'webhooks:write',
]);

const futureExpirationSchema = z
    .string()
    .datetime({ message: 'expires_at must be an ISO 8601 datetime string' })
    .refine((value) => new Date(value).getTime() > Date.now(), {
        message: 'expires_at must be in the future',
    });

export const createApiKeySchema = z.object({
    body: z
        .object({
            name: z.string().trim().min(1).max(100),
            scopes: z.array(apiKeyScopeSchema).min(1),
            rate_limit: z.number().int().min(1).max(100_000).optional(),
            description: z.string().trim().max(500).optional(),
            expires_at: futureExpirationSchema.optional(),
        })
        .strict(),
});

export const revokeApiKeySchema = z.object({
    params: z.object({ id: uuidSchema }),
});
