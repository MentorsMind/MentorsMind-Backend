import { AuditLogModel } from '../../models/audit-log.model';
import { SessionService } from '../session.service';

jest.mock('../../config/database', () => ({
  __esModule: true,
  default: { query: jest.fn() },
}));
jest.mock('../../config/redis', () => ({
  redis: {
    del: jest.fn(),
    expire: jest.fn(),
    get: jest.fn(),
    setex: jest.fn(),
  },
}));
jest.mock('../../models/audit-log.model', () => ({
  AuditLogModel: { create: jest.fn() },
}));
jest.mock('../../utils/logger.utils', () => ({
  logger: {
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  },
}));

describe('SessionService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('persists anomaly events to the audit log', async () => {
    const details = { flags: ['IP_ADDRESS_CHANGED'], currentIp: '203.0.113.1' };
    (AuditLogModel.create as jest.Mock).mockResolvedValue(null);

    await SessionService.recordAnomaly({
      userId: 'user-123',
      sessionId: 'session-456',
      type: 'SESSION_HIJACK_DETECTED',
      severity: 'critical',
      score: 80,
      description: 'Session hijacking detected',
      details,
    });

    expect(AuditLogModel.create).toHaveBeenCalledWith({
      level: 'critical',
      action: 'SESSION_HIJACK_DETECTED',
      message: 'Session hijacking detected',
      user_id: 'user-123',
      entity_type: 'session',
      entity_id: 'session-456',
      metadata: {
        sessionId: 'session-456',
        score: 80,
        details,
      },
      ip_address: null,
      user_agent: null,
    });
  });
});
