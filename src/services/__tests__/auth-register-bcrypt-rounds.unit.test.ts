import bcrypt from 'bcryptjs';
import { AuthService } from '../auth.service';
import pool from '../../config/database';
import { env } from '../../config/env';

jest.mock('../../config/database', () => ({
  __esModule: true,
  default: { query: jest.fn() },
}));
jest.mock('../../config/env', () => ({
  env: {
    BCRYPT_ROUNDS: '11',
    JWT_SECRET: 'test-secret',
    PASSWORD_EXPIRY_DAYS: '0',
    PASSWORD_HISTORY_COUNT: '0',
  },
}));
jest.mock('../../middleware/errorHandler', () => ({
  createError: jest.fn((message: string) => new Error(message)),
}));
jest.mock('../cache.service', () => ({ CacheService: { invalidatePattern: jest.fn() } }));
jest.mock('../token.service', () => ({
  TokenService: {
    issueTokens: jest.fn().mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    }),
  },
}));
jest.mock('../../utils/logger.utils', () => ({
  logger: { warn: jest.fn(), error: jest.fn() },
}));
jest.mock('../../queues/auth-attempt.queue', () => ({
  enqueueAuthAttempt: jest.fn().mockResolvedValue(undefined),
}));

describe('AuthService.register bcrypt rounds', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('hashes new passwords using env.BCRYPT_ROUNDS', async () => {
    const genSaltSpy = jest.spyOn(bcrypt, 'genSalt');
    let insertedHash = '';
    (pool.query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockImplementationOnce(async (_query: string, params: string[]) => {
        insertedHash = params[1];
        return { rows: [{ id: 'user-1', role: 'learner', user_tier: 'free' }] };
      });

    const result = await AuthService.register({
      email: 'new@example.com',
      password: 'Password123!',
      firstName: 'New',
      lastName: 'User',
      role: 'mentee',
    });

    const expectedRounds = Number(env.BCRYPT_ROUNDS);
    expect(result.userId).toBe('user-1');
    expect(genSaltSpy).toHaveBeenCalledWith(expectedRounds);
    expect(bcrypt.getRounds(insertedHash)).toBe(expectedRounds);
  });
});
