jest.mock('../../config/database', () => ({ __esModule: true, default: { query: jest.fn() } }));
jest.mock('../../middleware/errorHandler', () => ({
  createError: (code: string, statusCode: number) => Object.assign(new Error(code), { code, statusCode }),
}));
jest.mock('../../models/dispute.model', () => ({ DisputeModel: {} }));
jest.mock('../../models/audit-log.model', () => ({ AuditLogModel: {} }));
jest.mock('../../models/notifications.model', () => ({ NotificationType: {} }));
jest.mock('../dispute-state-machine.service', () => ({ DisputeStateMachine: {} }));
jest.mock('../sorobanEscrow.service', () => ({ SorobanEscrowService: {} }));
jest.mock('../database.service', () => ({ DatabaseService: { withTransaction: jest.fn() } }));
jest.mock('../notification.service', () => ({ NotificationService: {}, NotificationChannel: {}, NotificationPriority: {} }));
jest.mock('../outbox.service', () => ({ emitDisputeOpened: jest.fn(), emitDisputeResolved: jest.fn() }));

import pool from '../../config/database';
import { DisputeService } from '../disputes.service';
import { DatabaseService } from '../database.service';

describe('DisputeService.openDispute participant authorization', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rejects a user who is neither the mentor nor mentee with FORBIDDEN', async () => {
    (pool.query as jest.Mock).mockResolvedValue({
      rows: [{ mentor_id: 'mentor-1', mentee_id: 'mentee-1', escrow_id: 'escrow-1' }],
    });

    await expect(
      DisputeService.openDispute('session-1', 'unrelated-user', 'quality', 'test reason'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

    expect(DatabaseService.withTransaction).not.toHaveBeenCalled();
  });
});
