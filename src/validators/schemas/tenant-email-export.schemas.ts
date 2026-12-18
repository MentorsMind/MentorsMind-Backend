import { z } from "zod";

export const upsertTenantEmailTemplateSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(120),
    subject: z.string().trim().min(1).max(255),
    html: z.string().min(1).max(200_000),
    text: z.string().max(100_000).optional(),
  }),
});

export const previewTenantEmailTemplateSchema = z.object({
  params: z.object({
    name: z.string().trim().min(1).max(120),
  }),
  body: z
    .object({
      variables: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

export const rollbackTenantEmailTemplateSchema = z.object({
  params: z.object({
    name: z.string().trim().min(1).max(120),
  }),
  body: z
    .object({
      version: z.number().int().positive().optional(),
    })
    .optional(),
});

export const requestExportSchema = z.object({
  body: z
    .object({
      format: z.enum(["json", "csv", "pdf"]).optional().default("json"),
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
    })
    .optional(),
});
