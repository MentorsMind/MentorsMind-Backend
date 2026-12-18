import { z } from "zod";

export const consentFieldsSchema = z.object({
  body: z.object({
    marketing: z.boolean().optional(),
    analytics: z.boolean().optional(),
    personalization: z.boolean().optional(),
    third_party_sharing: z.boolean().optional(),
    necessary: z.boolean().optional(),
    policy_version: z.string().trim().min(1).max(64).optional(),
  }),
});

export const withdrawConsentSchema = z.object({
  body: z
    .object({
      withdrawal_reason: z.string().trim().max(1000).optional(),
    })
    .optional(),
});

export const issueCredentialSchema = z.object({
  body: z.object({
    subjectDid: z.string().trim().min(1).max(255),
    type: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]).optional(),
    claims: z.record(z.string(), z.unknown()).optional(),
    expirationDate: z.string().trim().optional(),
  }),
});

export const revokeCredentialSchema = z.object({
  params: z.object({
    credentialId: z.string().trim().min(1).max(255),
  }),
  body: z
    .object({
      reason: z.string().trim().max(500).optional(),
    })
    .optional(),
});

export const revokeCredentialsBatchSchema = z.object({
  body: z.object({
    credentialIds: z.array(z.string().trim().min(1).max(255)).min(1).max(100),
    reason: z.string().trim().max(500).optional(),
  }),
});
