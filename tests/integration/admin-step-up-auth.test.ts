import express from 'express';
import request from 'supertest';

jest.mock('../../src/middleware/auth.middleware', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = { id: 'admin-1', userId: 'admin-1', role: 'admin', mfaVerified: true };
    next();
  },
  requireRole: (_roles: string | string[]) => (_req: any, _res: any, next: any) => next(),
}));
jest.mock('../../src/middleware/admin-auth.middleware', () => ({
  requireAdmin: (_req: any, _res: any, next: any) => next(),
}));
jest.mock('../../src/services/admin.service', () => ({
  AdminService: { verifyStepUpCode: jest.fn() },
}));
jest.mock('../../src/middleware/audit-log.middleware', () => ({
  auditLogMiddleware: () => (_req: any, _res: any, next: any) => next(),
}));
jest.mock('../../src/middleware/idempotency.middleware', () => ({
  softIdempotency: (_req: any, _res: any, next: any) => next(),
}));
jest.mock('../../src/controllers/admin.controller', () => ({
  AdminController: new Proxy({}, { get: () => jest.fn((_req: any, res: any) => res.status(200).end()) }),
}));
jest.mock('../../src/controllers/webhook-events.controller', () => ({
  WebhookEventsController: {
    list: (_req: any, res: any) => res.status(200).end(),
    replay: (_req: any, res: any) => res.status(200).end(),
  },
}));
jest.mock('../../src/routes/admin/backup.routes', () => ({ __esModule: true, default: require('express').Router() }));
jest.mock('../../src/routes/admin/database-performance.routes', () => ({ __esModule: true, default: require('express').Router() }));
jest.mock('../../src/controllers/advanced-analytics.controller', () => ({ AdvancedAnalyticsController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/verification.controller', () => ({ VerificationController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/revenueReport.controller', () => ({ RevenueReportController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/jwks.controller', () => ({ JwksController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/recording-cleanup.controller', () => ({ RecordingCleanupController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/analytics-refresh-status.controller', () => ({ AnalyticsRefreshStatusController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/export-progress.controller', () => ({ ExportAdminController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/consent.controller', () => ({ ConsentController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/mentor-quality.controller', () => ({ MentorQualityController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/trace.controller', () => ({ TraceController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/escrow.controller', () => ({ EscrowController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/background-check.controller', () => ({ BackgroundCheckController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/controllers/wallet-reconciliation.controller', () => ({ WalletReconciliationController: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../../src/services/key-management.service', () => ({ __esModule: true, default: new Proxy({}, { get: () => jest.fn() }) }));

import adminRoutes from '../../src/routes/admin.routes';
import hsmAdminRoutes from '../../src/routes/admin/hsm.routes';
import escrowRoutes from '../../src/routes/escrow.routes';

const app = express();
app.use(express.json());
app.use('/admin', adminRoutes);
app.use('/admin/hsm', hsmAdminRoutes);
app.use('/escrow', escrowRoutes);

describe('Sensitive admin actions require fresh step-up TOTP', () => {
  it.each([
    ['ban user', '/admin/users/00000000-0000-4000-8000-000000000001/ban', 'put'],
    ['start impersonation', '/admin/users/00000000-0000-4000-8000-000000000001/impersonate', 'post'],
    ['rotate an HSM key', '/admin/hsm/keys/rotate/pii', 'post'],
    ['rotate all HSM keys', '/admin/hsm/keys/rotate-all', 'post'],
    ['escrow HSM keys', '/admin/hsm/keys/escrow', 'post'],
    ['manually release escrow', '/escrow/00000000-0000-4000-8000-000000000001/release', 'post'],
    ['refund escrow', '/escrow/00000000-0000-4000-8000-000000000001/refund', 'post'],
  ])('rejects %s without a fresh TOTP', async (_action, path, method) => {
    const response = await (request(app) as any)[method](path).send({});

    expect(response.status).toBe(428);
    expect(response.body).toEqual(expect.objectContaining({
      mfaRequired: true,
      errorCode: 'STEP_UP_MFA_REQUIRED',
    }));
  });
});
