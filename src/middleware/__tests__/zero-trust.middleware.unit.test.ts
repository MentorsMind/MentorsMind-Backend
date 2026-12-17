/**
 * Unit tests for the zeroTrust middleware.
 *
 * Strategy: mock RiskAssessmentService, PolicyEngineService, and
 * AuditLogService so the tests run without a database or network.
 * We verify that the middleware correctly allows, challenges (428), or
 * denies (403) based on the policy engine decision, and that it fails
 * closed (500) when the risk pipeline throws.
 */

import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../types/auth.types';

// ── Mocks ──────────────────────────────────────────────────────────────────

jest.mock('../../services/risk-assessment.service', () => ({
  RiskAssessmentService: {
    assess: jest.fn(),
  },
}));

jest.mock('../../services/policy-engine.service', () => ({
  PolicyEngineService: {
    evaluate: jest.fn(),
  },
}));

jest.mock('../../services/auditLog.service', () => ({
  AuditLogService: { log: jest.fn().mockResolvedValue(undefined) },
  extractIpAddress: jest.fn().mockReturnValue('127.0.0.1'),
}));

import { RiskAssessmentService } from '../../services/risk-assessment.service';
import { PolicyEngineService } from '../../services/policy-engine.service';
import { zeroTrust } from '../zero-trust.middleware';
import { RESOURCE_SENSITIVITY } from '../../config/security-policies';

// ── Helpers ────────────────────────────────────────────────────────────────

function makeReq(overrides: Partial<AuthenticatedRequest> = {}): AuthenticatedRequest {
  return {
    user: { id: 'user-1', userId: 'user-1', role: 'user' },
    headers: {},
    originalUrl: '/test',
    ...overrides,
  } as unknown as AuthenticatedRequest;
}

function makeRes(): Response & { _status?: number; _body?: unknown } {
  const res = {} as Response & { _status?: number; _body?: unknown };
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockImplementation((body) => {
    res._body = body;
    return res;
  });
  return res;
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('zeroTrust middleware', () => {
  let next: jest.MockedFunction<NextFunction>;

  beforeEach(() => {
    next = jest.fn();
    jest.clearAllMocks();
  });

  describe('unauthenticated request', () => {
    it('returns 401 and does not call next when req.user is absent', async () => {
      const middleware = zeroTrust(RESOURCE_SENSITIVITY.CRITICAL);
      const req = makeReq({ user: undefined });
      const res = makeRes();

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('policy decision: allow', () => {
    it('calls next and attaches riskContext when policy allows', async () => {
      (RiskAssessmentService.assess as jest.Mock).mockResolvedValue({
        score: 10,
        signals: ['clean_ip'],
      });
      (PolicyEngineService.evaluate as jest.Mock).mockReturnValue('allow');

      const middleware = zeroTrust(RESOURCE_SENSITIVITY.STANDARD);
      const req = makeReq();
      const res = makeRes();

      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect((req as any).riskContext).toEqual({ score: 10, signals: ['clean_ip'] });
      expect(res.status).not.toHaveBeenCalled();
    });
  });

  describe('policy decision: deny', () => {
    it('returns 403 and does not call next when policy denies', async () => {
      (RiskAssessmentService.assess as jest.Mock).mockResolvedValue({
        score: 90,
        signals: ['stolen_credential', 'tor_exit_node'],
      });
      (PolicyEngineService.evaluate as jest.Mock).mockReturnValue('deny');

      const middleware = zeroTrust(RESOURCE_SENSITIVITY.CRITICAL);
      const req = makeReq();
      const res = makeRes();

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('policy decision: step_up_mfa', () => {
    it('returns 428 when MFA is required and not satisfied', async () => {
      (RiskAssessmentService.assess as jest.Mock).mockResolvedValue({
        score: 55,
        signals: ['new_device'],
      });
      (PolicyEngineService.evaluate as jest.Mock).mockReturnValue('step_up_mfa');

      const middleware = zeroTrust(RESOURCE_SENSITIVITY.SENSITIVE);
      // No mfaVerified on user, no X-MFA-Verified header
      const req = makeReq({ user: { id: 'u1', userId: 'u1', role: 'user', mfaVerified: false } });
      const res = makeRes();

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(428);
      expect((res._body as any)?.mfaRequired).toBe(true);
      expect(next).not.toHaveBeenCalled();
    });

    it('calls next when step-up is required but mfaVerified=true in JWT', async () => {
      (RiskAssessmentService.assess as jest.Mock).mockResolvedValue({
        score: 55,
        signals: ['new_device'],
      });
      (PolicyEngineService.evaluate as jest.Mock).mockReturnValue('step_up_mfa');

      const middleware = zeroTrust(RESOURCE_SENSITIVITY.SENSITIVE);
      const req = makeReq({ user: { id: 'u1', userId: 'u1', role: 'user', mfaVerified: true } });
      const res = makeRes();

      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    });

    it('calls next when step-up is required and X-MFA-Verified header is true', async () => {
      (RiskAssessmentService.assess as jest.Mock).mockResolvedValue({
        score: 55,
        signals: ['new_device'],
      });
      (PolicyEngineService.evaluate as jest.Mock).mockReturnValue('step_up_mfa');

      const middleware = zeroTrust(RESOURCE_SENSITIVITY.SENSITIVE);
      const req = makeReq({
        headers: { 'x-mfa-verified': 'true' } as any,
      });
      const res = makeRes();

      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
    });
  });

  describe('error handling', () => {
    it('returns 500 and does not call next when risk pipeline throws', async () => {
      (RiskAssessmentService.assess as jest.Mock).mockRejectedValue(
        new Error('Redis down'),
      );

      const middleware = zeroTrust(RESOURCE_SENSITIVITY.CRITICAL);
      const req = makeReq();
      const res = makeRes();

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('resource sensitivity tiers', () => {
    it('evaluates using the CRITICAL sensitivity tier for admin routes', async () => {
      (RiskAssessmentService.assess as jest.Mock).mockResolvedValue({ score: 20, signals: [] });
      (PolicyEngineService.evaluate as jest.Mock).mockReturnValue('allow');

      const middleware = zeroTrust(RESOURCE_SENSITIVITY.CRITICAL);
      await middleware(makeReq(), makeRes(), next);

      expect(PolicyEngineService.evaluate).toHaveBeenCalledWith(
        20,
        RESOURCE_SENSITIVITY.CRITICAL,
      );
    });

    it('evaluates using the SENSITIVE sensitivity tier for wallet routes', async () => {
      (RiskAssessmentService.assess as jest.Mock).mockResolvedValue({ score: 20, signals: [] });
      (PolicyEngineService.evaluate as jest.Mock).mockReturnValue('allow');

      const middleware = zeroTrust(RESOURCE_SENSITIVITY.SENSITIVE);
      await middleware(makeReq(), makeRes(), next);

      expect(PolicyEngineService.evaluate).toHaveBeenCalledWith(
        20,
        RESOURCE_SENSITIVITY.SENSITIVE,
      );
    });
  });
});
