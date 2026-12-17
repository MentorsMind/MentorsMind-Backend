import express from 'express';
import request from 'supertest';

jest.mock('../../src/middleware/auth.middleware', () => ({
  authenticate: (req: any, res: any, next: any) => {
    const userId = req.header('x-test-user-id');
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    req.user = {
      id: userId,
      userId,
      role: req.header('x-test-user-role') || 'mentee',
    };
    next();
  },
}));
jest.mock('../../src/services/accountDeletion.service', () => ({
  accountDeletionService: {
    getDeletionRequestById: jest.fn(),
  },
}));
jest.mock('../../src/controllers/users.controller', () => ({
  UsersController: new Proxy({}, { get: () => jest.fn() }),
}));
jest.mock('../../src/controllers/dataExport.controller', () => ({
  DataExportController: new Proxy({}, { get: () => jest.fn() }),
}));
jest.mock('../../src/controllers/recommendation.controller', () => ({
  RecommendationController: new Proxy({}, { get: () => jest.fn() }),
}));
jest.mock('../../src/services/upload.service', () => ({ MAX_AVATAR_SIZE_BYTES: 1 }));
jest.mock('../../src/middleware/image-upload.middleware', () => ({
  createImageUploadMiddleware: () => ({ single: () => (_req: any, _res: any, next: any) => next() }),
}));
jest.mock('../../src/middleware/content-moderation.middleware', () => ({
  screenBio: (_req: any, _res: any, next: any) => next(),
}));

import { accountRouter } from '../../src/routes/users.routes';
import { accountDeletionService } from '../../src/services/accountDeletion.service';

const app = express();
app.use('/api/v1/account', accountRouter);

describe('GET /api/v1/account/deletion-status/:requestId authorization', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (accountDeletionService.getDeletionRequestById as jest.Mock).mockResolvedValue({
      id: 'owner-1',
      deletion_requested_at: new Date('2026-01-01T00:00:00.000Z'),
      deletion_scheduled_for: new Date('2026-01-31T00:00:00.000Z'),
      deletion_completed_at: null,
    });
  });

  it('rejects unauthenticated requests', async () => {
    const response = await request(app).get('/api/v1/account/deletion-status/owner-1');

    expect(response.status).toBe(401);
    expect(accountDeletionService.getDeletionRequestById).not.toHaveBeenCalled();
  });

  it('rejects access by a different user', async () => {
    const response = await request(app)
      .get('/api/v1/account/deletion-status/owner-1')
      .set('x-test-user-id', 'other-user');

    expect(response.status).toBe(403);
  });

  it('allows the account owner and admins', async () => {
    const ownerResponse = await request(app)
      .get('/api/v1/account/deletion-status/owner-1')
      .set('x-test-user-id', 'owner-1');
    const adminResponse = await request(app)
      .get('/api/v1/account/deletion-status/owner-1')
      .set('x-test-user-id', 'admin-1')
      .set('x-test-user-role', 'admin');

    expect(ownerResponse.status).toBe(200);
    expect(adminResponse.status).toBe(200);
  });
});
