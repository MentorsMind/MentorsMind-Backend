import express from 'express';
import request from 'supertest';

jest.mock('../../src/middleware/auth.middleware', () => ({
  authenticate: (req: any, res: any, next: any) => {
    const userId = req.header('x-test-user-id');
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    req.user = { id: userId, userId, role: 'mentee' };
    next();
  },
  requireRole: (roles: string[]) => (req: any, res: any, next: any) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
    next();
  },
}));
jest.mock('../../src/config/database', () => ({
  __esModule: true,
  default: { query: jest.fn() },
}));
jest.mock('../../src/services/sorobanEscrow.service', () => ({ SorobanEscrowService: {} }));
jest.mock('../../src/services/database.service', () => ({ DatabaseService: {} }));
jest.mock('../../src/services/notification.service', () => ({ NotificationService: {} }));
jest.mock('../../src/services/outbox.service', () => ({
  emitDisputeOpened: jest.fn(),
  emitDisputeResolved: jest.fn(),
}));
jest.mock('../../src/models/dispute.model', () => ({ DisputeModel: {} }));
jest.mock('../../src/models/audit-log.model', () => ({ AuditLogModel: {} }));
jest.mock('../../src/middleware/errorHandler', () => ({
  createError: (code: string, statusCode: number) => Object.assign(new Error(code), { code, statusCode }),
}));

import disputesRoutes from '../../src/routes/disputes.routes';
import pool from '../../src/config/database';

const app = express();
app.use(express.json());
app.use('/api/v1/disputes', disputesRoutes);

describe('Dispute participant authorization', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (pool.query as jest.Mock).mockResolvedValue({
      rows: [{ mentor_id: 'mentor-1', mentee_id: 'mentee-1', escrow_id: null }],
    });
  });

  it('returns 403 when an authenticated non-participant opens a dispute', async () => {
    const response = await request(app)
      .post('/api/v1/disputes')
      .set('x-test-user-id', 'unrelated-user')
      .send({
        session_id: '123e4567-e89b-12d3-a456-426614174000',
        type: 'service_quality',
        reason: 'The service did not meet the agreed expectations',
      });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });
});
