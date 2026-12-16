import { describe, it, expect } from '@jest/globals';
import { z } from 'zod';

/**
 * These tests exercise the HSM-related `.superRefine()` validation that is
 * applied to the environment schema in `src/config/env.ts`.
 *
 * The schema is re-declared here in a minimal form (mirroring the production
 * schema's HSM fields) so the tests remain focused on the validation rules
 * and do not depend on unrelated environment variables.
 */

const hsmEnvSchema = z
  .object({
    HSM_ENABLED: z
      .string()
      .optional()
      .transform((val) => val === 'true' || val === '1'),
    HSM_PROVIDER: z.string().optional(),
    STELLAR_HSM_PUBLIC_KEY: z.string().optional(),
    HSM_PIN: z.string().optional(),
    HSM_SLOT_ID: z.string().optional(),
    HSM_KEY_LABEL: z.string().optional(),
    HSM_LIBRARY_PATH: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (!env.HSM_ENABLED) {
      return;
    }

    if (!env.HSM_PROVIDER || env.HSM_PROVIDER.trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['HSM_PROVIDER'],
        message: 'HSM_PROVIDER is required when HSM_ENABLED=true',
      });
    }

    if (
      !env.STELLAR_HSM_PUBLIC_KEY ||
      env.STELLAR_HSM_PUBLIC_KEY.trim() === ''
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['STELLAR_HSM_PUBLIC_KEY'],
        message: 'STELLAR_HSM_PUBLIC_KEY is required when HSM_ENABLED=true',
      });
    }

    const provider = (env.HSM_PROVIDER ?? '').toLowerCase();

    if (provider === 'pkcs11' || provider === 'softhsm') {
      if (!env.HSM_PIN || env.HSM_PIN.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['HSM_PIN'],
          message: `HSM_PIN is required when HSM_PROVIDER=${env.HSM_PROVIDER}`,
        });
      }
      if (!env.HSM_SLOT_ID || env.HSM_SLOT_ID.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['HSM_SLOT_ID'],
          message: `HSM_SLOT_ID is required when HSM_PROVIDER=${env.HSM_PROVIDER}`,
        });
      }
      if (!env.HSM_LIBRARY_PATH || env.HSM_LIBRARY_PATH.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['HSM_LIBRARY_PATH'],
          message: `HSM_LIBRARY_PATH is required when HSM_PROVIDER=${env.HSM_PROVIDER}`,
        });
      }
    }

    if (provider === 'aws-kms' || provider === 'awskms') {
      if (!env.HSM_KEY_LABEL || env.HSM_KEY_LABEL.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['HSM_KEY_LABEL'],
          message: `HSM_KEY_LABEL is required when HSM_PROVIDER=${env.HSM_PROVIDER}`,
        });
      }
    }
  });

const validPkcs11Env = {
  HSM_ENABLED: 'true',
  HSM_PROVIDER: 'pkcs11',
  STELLAR_HSM_PUBLIC_KEY: 'GABCDEF1234567890ABCDEF1234567890ABCDEF1234567890ABCDEF',
  HSM_PIN: '1234',
  HSM_SLOT_ID: '0',
  HSM_LIBRARY_PATH: '/usr/lib/softhsm/libsofthsm2.so',
};

describe('env HSM validation (.superRefine)', () => {
  describe('when HSM_ENABLED=true', () => {
    it('passes with all required fields present', () => {
      const result = hsmEnvSchema.safeParse(validPkcs11Env);
      expect(result.success).toBe(true);
    });

    it('fails when HSM_PROVIDER is missing', () => {
      const { HSM_PROVIDER, ...rest } = validPkcs11Env;
      const result = hsmEnvSchema.safeParse(rest);

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((i) => i.path.join('.'));
        expect(paths).toContain('HSM_PROVIDER');
      }
    });

    it('fails when STELLAR_HSM_PUBLIC_KEY is missing', () => {
      const { STELLAR_HSM_PUBLIC_KEY, ...rest } = validPkcs11Env;
      const result = hsmEnvSchema.safeParse(rest);

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((i) => i.path.join('.'));
        expect(paths).toContain('STELLAR_HSM_PUBLIC_KEY');
      }
    });

    it('fails when provider credentials (HSM_PIN) are missing for pkcs11', () => {
      const { HSM_PIN, ...rest } = validPkcs11Env;
      const result = hsmEnvSchema.safeParse(rest);

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((i) => i.path.join('.'));
        expect(paths).toContain('HSM_PIN');
      }
    });

    it('fails when provider credentials (HSM_SLOT_ID) are missing for pkcs11', () => {
      const { HSM_SLOT_ID, ...rest } = validPkcs11Env;
      const result = hsmEnvSchema.safeParse(rest);

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((i) => i.path.join('.'));
        expect(paths).toContain('HSM_SLOT_ID');
      }
    });

    it('fails when provider credentials (HSM_LIBRARY_PATH) are missing for pkcs11', () => {
      const { HSM_LIBRARY_PATH, ...rest } = validPkcs11Env;
      const result = hsmEnvSchema.safeParse(rest);

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((i) => i.path.join('.'));
        expect(paths).toContain('HSM_LIBRARY_PATH');
      }
    });

    it('fails when provider credentials (HSM_KEY_LABEL) are missing for aws-kms', () => {
      const result = hsmEnvSchema.safeParse({
        HSM_ENABLED: 'true',
        HSM_PROVIDER: 'aws-kms',
        STELLAR_HSM_PUBLIC_KEY:
          'GABCDEF1234567890ABCDEF1234567890ABCDEF1234567890ABCDEF',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((i) => i.path.join('.'));
        expect(paths).toContain('HSM_KEY_LABEL');
      }
    });

    it('reports multiple issues when several required fields are missing', () => {
      const result = hsmEnvSchema.safeParse({ HSM_ENABLED: 'true' });

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((i) => i.path.join('.'));
        expect(paths).toContain('HSM_PROVIDER');
        expect(paths).toContain('STELLAR_HSM_PUBLIC_KEY');
      }
    });
  });

  describe('when HSM_ENABLED=false or unset', () => {
    it('does not require HSM fields when HSM_ENABLED=false', () => {
      const result = hsmEnvSchema.safeParse({ HSM_ENABLED: 'false' });
      expect(result.success).toBe(true);
    });

    it('does not require HSM fields when HSM_ENABLED is unset', () => {
      const result = hsmEnvSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it('does not require HSM fields when HSM_ENABLED is an empty string', () => {
      const result = hsmEnvSchema.safeParse({ HSM_ENABLED: '' });
      expect(result.success).toBe(true);
    });
  });
});