import { Request, Response } from 'express';
import { Sequelize } from 'sequelize';
import { createAuditService } from '../../src/modules/audit/application/audit-service';
import { createSettingsControllers } from '../../src/modules/settings/presentation/controllers';
import { SettingsRepository } from '../../src/modules/settings/domain/repositories';

jest.mock('../../src/modules/audit/application/audit-service', () => ({
  createAuditService: jest.fn(() => ({ record: jest.fn().mockResolvedValue({}) })),
}));

describe('settings controllers', () => {
  it('writes the setting and audit event in the same transaction', async () => {
    const transaction = {};
    const sequelize = {
      transaction: async <T>(callback: (tx: object) => Promise<T>) => callback(transaction),
    } as unknown as Sequelize;
    const settingId = '00000000-0000-4000-8000-000000000099';
    const repository: SettingsRepository = {
      listForScopes: jest.fn().mockResolvedValue([]),
      find: jest.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: settingId,
          scopeType: 'RESTAURANT',
          scopeId: '00000000-0000-4000-8000-000000000003',
          organizationId: '00000000-0000-4000-8000-000000000001',
          workspaceId: '00000000-0000-4000-8000-000000000002',
          restaurantId: '00000000-0000-4000-8000-000000000003',
          outletId: null,
          key: 'features.onlineOrderingEnabled',
          value: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      save: jest.fn(),
      remove: jest.fn(),
    } as unknown as SettingsRepository;
    const scope = {
      scopeType: 'RESTAURANT' as const,
      scopeId: '00000000-0000-4000-8000-000000000003',
      organizationId: '00000000-0000-4000-8000-000000000001',
      workspaceId: '00000000-0000-4000-8000-000000000002',
      restaurantId: '00000000-0000-4000-8000-000000000003',
    };
    const controllers = createSettingsControllers(repository, async () => scope, sequelize);
    const response = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response;
    const request = {
      params: { key: 'features.onlineOrderingEnabled' },
      body: { scopeType: scope.scopeType, scopeId: scope.scopeId, value: true },
      context: { authenticatedUserId: 'actor-1', sessionId: 'session-1', organizationId: scope.organizationId },
      ip: '127.0.0.1',
      header: jest.fn().mockReturnValue('test-agent'),
    } as unknown as Request;
    const next = jest.fn();

    await controllers.update(request, response, next);

    const auditRecord = jest.mocked(createAuditService).mock.results[0]?.value.record;
    expect(repository.save).toHaveBeenCalledWith(scope, 'features.onlineOrderingEnabled', true, transaction);
    expect(auditRecord).toHaveBeenCalledWith(expect.objectContaining({
      domain: 'SETTINGS',
      action: 'CREATE',
      actorUserId: 'actor-1',
      resourceType: 'SCOPED_SETTING',
      resourceId: settingId,
      scopeType: 'RESTAURANT',
      scopeId: scope.scopeId,
      metadata: { key: 'features.onlineOrderingEnabled', scopeType: 'RESTAURANT' },
      afterState: { value: true },
    }), { transaction });
    expect(response.status).toHaveBeenCalledWith(200);
    expect(next).not.toHaveBeenCalled();
  });
});
