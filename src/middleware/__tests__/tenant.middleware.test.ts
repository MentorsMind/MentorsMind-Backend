import { tenantMiddleware } from '../tenant.middleware';
import { TenantModel } from '../../models/tenant.model';
import { TenantContext } from '../../utils/tenant-context.utils';

jest.mock('../../models/tenant.model', () => ({
  TenantModel: {
    findByDomain: jest.fn(),
  },
}));

jest.mock('../../utils/logger.utils', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

describe('tenantMiddleware', () => {
  const originalEnv = process.env.MULTI_TENANT_ENFORCED;

  afterEach(() => {
    jest.clearAllMocks();
    process.env.MULTI_TENANT_ENFORCED = originalEnv;
  });

  it('fails closed with 503 when tenant resolution errors and multi-tenancy is enforced', async () => {
    (TenantModel.findByDomain as jest.Mock).mockRejectedValue(new Error('db down'));
    process.env.MULTI_TENANT_ENFORCED = 'true';

    const req: any = { hostname: 'tenant.example.com' };
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const res: any = { status };
    const next = jest.fn();
    const runSpy = jest.spyOn(TenantContext, 'run');

    await tenantMiddleware(req, res, next);

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith({ success: false, error: 'Tenant resolution unavailable.' });
    expect(next).not.toHaveBeenCalled();
    expect(runSpy).not.toHaveBeenCalled();
  });

  it('continues without tenant context when tenant resolution errors and enforcement is disabled', async () => {
    (TenantModel.findByDomain as jest.Mock).mockRejectedValue(new Error('db down'));
    delete process.env.MULTI_TENANT_ENFORCED;

    const req: any = { hostname: 'tenant.example.com' };
    const res: any = { status: jest.fn() };
    const next = jest.fn();
    const runSpy = jest.spyOn(TenantContext, 'run').mockImplementation((_ctx: any, cb: any) => cb());

    await tenantMiddleware(req, res, next);

    expect(runSpy).toHaveBeenCalledWith(null, expect.any(Function));
    expect(next).toHaveBeenCalledTimes(1);
  });
});
