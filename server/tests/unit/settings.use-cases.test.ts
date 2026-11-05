import { createSettingsUseCases } from '../../src/modules/settings/application/use-cases';
import { SettingsRepository } from '../../src/modules/settings/domain/repositories';
import { settingsKeyParamsSchema, settingsUpdateSchema } from '../../src/modules/settings/presentation/validators';

const organizationId = '00000000-0000-4000-8000-000000000001';
const workspaceId = '00000000-0000-4000-8000-000000000002';
const restaurantId = '00000000-0000-4000-8000-000000000003';
const outletId = '00000000-0000-4000-8000-000000000004';

function scope(scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET') {
  return {
    scopeType,
    scopeId: {
      ORGANIZATION: organizationId,
      WORKSPACE: workspaceId,
      RESTAURANT: restaurantId,
      OUTLET: outletId,
    }[scopeType],
    organizationId,
    ...(scopeType !== 'ORGANIZATION' ? { workspaceId } : {}),
    ...(['RESTAURANT', 'OUTLET'].includes(scopeType) ? { restaurantId } : {}),
    ...(scopeType === 'OUTLET' ? { outletId } : {}),
  };
}

describe('settings use cases', () => {
  it('validates supported keys and strict boolean update payloads', () => {
    expect(settingsKeyParamsSchema.validate({ key: 'features.onlineOrderingEnabled' }).error).toBeUndefined();
    expect(settingsKeyParamsSchema.validate({ key: 'system.secret' }).error).toBeDefined();
    expect(settingsUpdateSchema.validate({
      scopeType: 'OUTLET',
      scopeId: outletId,
      value: 'false',
    }).error).toBeDefined();
  });

  it('resolves an inherited restriction and prevents a lower-scope re-enable', async () => {
    const repository: SettingsRepository = {
      listForScopes: jest.fn().mockResolvedValue([
        { scopeType: 'RESTAURANT', scopeId: restaurantId, key: 'features.onlineOrderingEnabled', value: false },
      ]),
      find: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as unknown as SettingsRepository;
    const useCases = createSettingsUseCases(repository);

    const [setting] = await useCases.get(scope('OUTLET'));

    expect(setting.value).toBe(false);
    expect(setting.sourceScope).toEqual({ scopeType: 'RESTAURANT', scopeId: restaurantId });
    expect(setting.isRestrictedByAncestor).toBe(true);
    await expect(useCases.save(scope('OUTLET'), 'features.onlineOrderingEnabled', true)).rejects.toMatchObject({ status: 403 });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('allows feature restrictions at outlet and restaurant scopes', async () => {
    const repository: SettingsRepository = {
      listForScopes: jest.fn().mockResolvedValue([]),
      find: jest.fn(),
      save: jest.fn().mockResolvedValue({}),
      remove: jest.fn(),
    } as unknown as SettingsRepository;
    const useCases = createSettingsUseCases(repository);

    await useCases.save(scope('OUTLET'), 'features.qrOrderingEnabled', false);
    expect(repository.save).toHaveBeenCalledWith(scope('OUTLET'), 'features.qrOrderingEnabled', false, undefined);
    await useCases.save(scope('RESTAURANT'), 'features.qrOrderingEnabled', false);
    expect(repository.save).toHaveBeenCalledWith(scope('RESTAURANT'), 'features.qrOrderingEnabled', false, undefined);
  });

  it('resets the local override and returns the resolved hierarchy', async () => {
    const repository: SettingsRepository = {
      listForScopes: jest.fn().mockResolvedValue([]),
      find: jest.fn(),
      save: jest.fn(),
      remove: jest.fn().mockResolvedValue(true),
    } as unknown as SettingsRepository;
    const useCases = createSettingsUseCases(repository);

    const result = await useCases.reset(scope('OUTLET'), 'features.onlineOrderingEnabled');

    expect(repository.remove).toHaveBeenCalledWith('OUTLET', outletId, 'features.onlineOrderingEnabled', undefined);
    expect(result[0].value).toBeNull();
  });

  it('exposes and persists supported restrictions at organization and workspace scopes', async () => {
    const repository: SettingsRepository = {
      listForScopes: jest.fn().mockResolvedValue([]),
      find: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as unknown as SettingsRepository;
    const useCases = createSettingsUseCases(repository);

    expect((await useCases.get(scope('ORGANIZATION'))).map((setting) => setting.definition.key)).toEqual([
      'features.onlineOrderingEnabled',
      'features.qrOrderingEnabled',
    ]);
    await useCases.save(scope('WORKSPACE'), 'features.onlineOrderingEnabled', false);
    expect(repository.save).toHaveBeenCalledWith(scope('WORKSPACE'), 'features.onlineOrderingEnabled', false, undefined);
  });
});
