/**
 * Unit tests for AdaptiveAuthService challenge verification.
 *
 * Covers:
 *  - TOTP challenges delegated to MfaService.verifyChallenge (totp)
 *  - SMS OTP challenges delegated to MfaService.verifyChallenge (sms)
 *  - Email OTP challenges delegated to MfaService.verifyChallenge (email)
 *  - completeChallengeResponse: expired challenge is rejected
 *  - completeChallengeResponse: already-completed challenge cannot be replayed
 *  - completeChallengeResponse: valid challenge updates auth strength
 */

// ── Mocks ──────────────────────────────────────────────────────────────────

jest.mock('../../config/database', () => ({
  default: { query: jest.fn() },
  __esModule: true,
}));

jest.mock('../../utils/logger.utils', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

jest.mock('../../services/mfa.service', () => ({
  MfaService: {
    verifyChallenge: jest.fn(),
  },
}));

jest.mock('../../services/risk-engine.service', () => ({
  RiskEngineService: {
    trustDevice: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../services/behavioral-biometrics.service', () => ({
  BehavioralBiometricsService: {
    verifyBehavioralBiometrics: jest.fn(),
  },
}));

import pool from '../../config/database';
import { MfaService } from '../../services/mfa.service';
import { AdaptiveAuthService } from '../../services/adaptive-auth.service';

const mockQuery = pool.query as jest.Mock;
const mockMfaVerify = MfaService.verifyChallenge as jest.Mock;

// ── Helpers ────────────────────────────────────────────────────────────────

const FUTURE = new Date(Date.now() + 10 * 60 * 1000); // 10 min from now
const PAST = new Date(Date.now() - 60 * 1000);         // 1 min ago

/** Simulate a valid, unexpired, uncompleted challenge row in DB */
function dbChallenge(type: string, expiresAt: Date = FUTURE) {
  return {
    rows: [{ type, required: true, expires_at: expiresAt, metadata: {} }],
    rowCount: 1,
  };
}

/** Simulate no rows returned from DB */
const dbEmpty = { rows: [], rowCount: 0 };

/** Simulate the UPDATE returning the new strength */
const dbStrengthRow = { rows: [{ strength_score: 70 }], rowCount: 1 };

// ── verifyChallenge (unit tests for the routing/delegation logic) ──────────

describe('AdaptiveAuthService.verifyChallenge', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('mfa (totp)', () => {
    it('returns success when MfaService reports valid TOTP', async () => {
      mockMfaVerify.mockResolvedValue({ valid: true, deviceId: 'dev-1' });

      const result = await AdaptiveAuthService.verifyChallenge(
        'mfa',
        { method: 'totp', token: '123456' },
        {},
        'user-1',
      );

      expect(mockMfaVerify).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-1', method: 'totp' }),
      );
      expect(result.success).toBe(true);
    });

    it('returns failure when MfaService reports invalid TOTP', async () => {
      mockMfaVerify.mockResolvedValue({ valid: false, error: 'Invalid TOTP code' });

      const result = await AdaptiveAuthService.verifyChallenge(
        'mfa',
        { method: 'totp', token: 'wrong' },
        {},
        'user-1',
      );

      expect(result.success).toBe(false);
      expect(result.reason).toMatch(/Invalid TOTP code/i);
    });

    it('returns failure when MfaService throws', async () => {
      mockMfaVerify.mockRejectedValue(new Error('DB error'));

      const result = await AdaptiveAuthService.verifyChallenge(
        'mfa',
        { method: 'totp', token: '123456' },
        {},
        'user-1',
      );

      expect(result.success).toBe(false);
      expect(result.reason).toMatch(/MFA verification failed/i);
    });
  });

  describe('email_verification', () => {
    it('delegates to MfaService email method and returns success', async () => {
      mockMfaVerify.mockResolvedValue({ valid: true });

      const result = await AdaptiveAuthService.verifyChallenge(
        'email_verification',
        { code: 'ABC123' },
        {},
        'user-2',
      );

      expect(mockMfaVerify).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-2', method: 'email' }),
      );
      expect(result.success).toBe(true);
      expect(result.reason).toMatch(/Email verified/i);
    });

    it('returns failure on invalid email OTP', async () => {
      mockMfaVerify.mockResolvedValue({ valid: false, error: 'Invalid code' });

      const result = await AdaptiveAuthService.verifyChallenge(
        'email_verification',
        { code: 'WRONG' },
        {},
        'user-2',
      );

      expect(result.success).toBe(false);
      expect(result.reason).toMatch(/Invalid code/i);
    });
  });

  describe('sms_verification', () => {
    it('delegates to MfaService sms method and returns success', async () => {
      mockMfaVerify.mockResolvedValue({ valid: true });

      const result = await AdaptiveAuthService.verifyChallenge(
        'sms_verification',
        { code: '654321' },
        {},
        'user-3',
      );

      expect(mockMfaVerify).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-3', method: 'sms' }),
      );
      expect(result.success).toBe(true);
      expect(result.reason).toMatch(/SMS verified/i);
    });

    it('returns failure on invalid SMS OTP', async () => {
      mockMfaVerify.mockResolvedValue({ valid: false, error: 'Invalid code' });

      const result = await AdaptiveAuthService.verifyChallenge(
        'sms_verification',
        { code: 'BAD' },
        {},
        'user-3',
      );

      expect(result.success).toBe(false);
    });
  });
});

// ── verifyEmailCode / verifySmsCode (helpers that also delegate) ───────────

describe('AdaptiveAuthService.verifyEmailCode', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns success when MfaService email challenge is valid', async () => {
    mockMfaVerify.mockResolvedValue({ valid: true });
    const result = await AdaptiveAuthService.verifyEmailCode('user-1', 'OTP123');
    expect(result.success).toBe(true);
    expect(result.reason).toMatch(/Email verified/i);
  });

  it('returns failure with the upstream error message on invalid code', async () => {
    mockMfaVerify.mockResolvedValue({ valid: false, error: 'No valid codes found' });
    const result = await AdaptiveAuthService.verifyEmailCode('user-1', 'BAD');
    expect(result.success).toBe(false);
    expect(result.reason).toMatch(/No valid codes found/i);
  });
});

describe('AdaptiveAuthService.verifySmsCode', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns success when MfaService sms challenge is valid', async () => {
    mockMfaVerify.mockResolvedValue({ valid: true });
    const result = await AdaptiveAuthService.verifySmsCode('user-1', '999888');
    expect(result.success).toBe(true);
  });

  it('returns failure on expired SMS OTP', async () => {
    mockMfaVerify.mockResolvedValue({ valid: false, error: 'No valid codes found' });
    const result = await AdaptiveAuthService.verifySmsCode('user-1', 'EXPIRED');
    expect(result.success).toBe(false);
    expect(result.reason).toMatch(/No valid codes found/i);
  });
});

// ── completeChallengeResponse ─────────────────────────────────────────────

describe('AdaptiveAuthService.completeChallengeResponse', () => {
  const userId = 'user-99';
  const challengeId = 'challenge_totp';
  const sessionId = 'sess-1';

  beforeEach(() => jest.clearAllMocks());

  it('rejects when challenge is not found in DB (already completed or never existed)', async () => {
    // SELECT returns no rows — challenge already completed
    mockQuery.mockResolvedValueOnce(dbEmpty);

    const result = await AdaptiveAuthService.completeChallengeResponse(
      userId,
      challengeId,
      { method: 'totp', token: '123456' },
      sessionId,
    );

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/not found or already completed/i);
    // Demonstrates replay prevention: second call with same challengeId fails
  });

  it('rejects an expired challenge and does not verify the token', async () => {
    mockQuery.mockResolvedValueOnce(dbChallenge('mfa', PAST));

    const result = await AdaptiveAuthService.completeChallengeResponse(
      userId,
      challengeId,
      { method: 'totp', token: '123456' },
      sessionId,
    );

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/expired/i);
    // MfaService should NOT have been called
    expect(mockMfaVerify).not.toHaveBeenCalled();
  });

  it('succeeds for a valid TOTP challenge and returns updated strength', async () => {
    // 1. SELECT challenge row
    mockQuery.mockResolvedValueOnce(dbChallenge('mfa', FUTURE));
    // 2. UPDATE auth_challenges SET completed_at
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    // 3. UPDATE adaptive_auth_sessions returning strength_score
    mockQuery.mockResolvedValueOnce(dbStrengthRow);

    mockMfaVerify.mockResolvedValue({ valid: true });

    const result = await AdaptiveAuthService.completeChallengeResponse(
      userId,
      challengeId,
      { method: 'totp', token: '123456' },
      sessionId,
    );

    expect(result.success).toBe(true);
    expect(result.newStrength).toBe(70);
    expect(mockMfaVerify).toHaveBeenCalledTimes(1);
  });

  it('marks challenge completed_at to prevent replay', async () => {
    mockQuery.mockResolvedValueOnce(dbChallenge('mfa', FUTURE));
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 }); // UPDATE completed
    mockQuery.mockResolvedValueOnce(dbStrengthRow);

    mockMfaVerify.mockResolvedValue({ valid: true });

    await AdaptiveAuthService.completeChallengeResponse(
      userId,
      challengeId,
      { method: 'totp', token: '123456' },
      sessionId,
    );

    // The UPDATE to auth_challenges must have been called
    const updateCall = mockQuery.mock.calls.find(
      (args) =>
        typeof args[0] === 'string' &&
        args[0].includes('UPDATE auth_challenges') &&
        args[0].includes('completed_at'),
    );
    expect(updateCall).toBeDefined();
  });

  it('returns failure and logs when MFA token is invalid', async () => {
    mockQuery.mockResolvedValueOnce(dbChallenge('mfa', FUTURE));
    // logFailedChallenge UPDATE
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

    mockMfaVerify.mockResolvedValue({ valid: false, error: 'Invalid TOTP code' });

    const result = await AdaptiveAuthService.completeChallengeResponse(
      userId,
      challengeId,
      { method: 'totp', token: 'WRONG' },
      sessionId,
    );

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/Invalid TOTP code/i);
  });
});
