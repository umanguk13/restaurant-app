import { createNotificationSettingsUseCases, createOutletSettingsUseCases, createRestaurantSettingsUseCases } from '../../src/modules/restaurant-admin/application/use-cases';
import { NotificationSettingsRepository, OutletSettingsRepository, RestaurantSettingsRepository } from '../../src/modules/restaurant-admin/domain/repositories';
import { NotificationSettings, OutletSettings, RestaurantSettings } from '../../src/modules/restaurant-admin/domain/entities';
import { OutletRepository, RestaurantRepository } from '../../src/modules/tenancy/domain/repositories';

function createRestaurantRepository(overrides: Partial<RestaurantRepository> = {}): jest.Mocked<RestaurantRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<RestaurantRepository>;
}

function createOutletRepository(overrides: Partial<OutletRepository> = {}): jest.Mocked<OutletRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<OutletRepository>;
}

function createRestaurantSettingsRepository(overrides: Partial<RestaurantSettingsRepository> = {}): jest.Mocked<RestaurantSettingsRepository> {
  return {
    findByRestaurantId: jest.fn(),
    save: jest.fn(),
    ...overrides,
  } as jest.Mocked<RestaurantSettingsRepository>;
}

function createOutletSettingsRepository(overrides: Partial<OutletSettingsRepository> = {}): jest.Mocked<OutletSettingsRepository> {
  return {
    findByOutletId: jest.fn(),
    save: jest.fn(),
    ...overrides,
  } as jest.Mocked<OutletSettingsRepository>;
}

function createNotificationSettingsRepository(overrides: Partial<NotificationSettingsRepository> = {}): jest.Mocked<NotificationSettingsRepository> {
  return {
    findByRestaurantId: jest.fn(),
    save: jest.fn(),
    ...overrides,
  } as jest.Mocked<NotificationSettingsRepository>;
}

describe('restaurant admin use cases', () => {
  it('saves restaurant settings when the parent restaurant exists', async () => {
    const restaurantRepository = createRestaurantRepository({ findById: jest.fn().mockResolvedValue({ id: 'rest-1' } as never) });
    const settingsRepository = createRestaurantSettingsRepository({ save: jest.fn().mockResolvedValue({ id: 'settings-1', restaurantId: 'rest-1' } as RestaurantSettings) });
    const useCases = createRestaurantSettingsUseCases(settingsRepository, restaurantRepository);

    await useCases.save('rest-1', { timezone: 'Asia/Kolkata', currency: 'INR', locale: 'en-IN' });

    expect(settingsRepository.save).toHaveBeenCalledWith('rest-1', { timezone: 'Asia/Kolkata', currency: 'INR', locale: 'en-IN' });
  });

  it('rejects outlet settings when the outlet does not exist', async () => {
    const outletRepository = createOutletRepository({ findById: jest.fn().mockResolvedValue(null) });
    const settingsRepository = createOutletSettingsRepository();
    const useCases = createOutletSettingsUseCases(settingsRepository, outletRepository);

    await expect(useCases.save('out-1', { timezone: 'Asia/Kolkata' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    expect(settingsRepository.save).not.toHaveBeenCalled();
  });

  it('returns notification settings only after they are created', async () => {
    const restaurantRepository = createRestaurantRepository({ findById: jest.fn().mockResolvedValue({ id: 'rest-1' } as never) });
    const settingsRepository = createNotificationSettingsRepository({
      findByRestaurantId: jest.fn().mockResolvedValue({ id: 'notify-1', restaurantId: 'rest-1', emailEnabled: true, smsEnabled: false, whatsappEnabled: false, pushEnabled: false } as NotificationSettings),
    });
    const useCases = createNotificationSettingsUseCases(settingsRepository, restaurantRepository);

    const settings = await useCases.get('rest-1');

    expect(settings.id).toBe('notify-1');
    expect(settingsRepository.findByRestaurantId).toHaveBeenCalledWith('rest-1');
  });

  it('updates restaurant settings singleton records instead of duplicating them', async () => {
    const restaurantRepository = createRestaurantRepository({ findById: jest.fn().mockResolvedValue({ id: 'rest-1' } as never) });
    const existing = { id: 'settings-1', restaurantId: 'rest-1' } as RestaurantSettings;
    const settingsRepository = createRestaurantSettingsRepository({
      findByRestaurantId: jest.fn().mockResolvedValue(existing),
      save: jest.fn().mockResolvedValue(existing),
    });
    const useCases = createRestaurantSettingsUseCases(settingsRepository, restaurantRepository);

    await useCases.save('rest-1', { displayName: 'Northwind Bistro' });

    expect(settingsRepository.save).toHaveBeenCalledTimes(1);
    expect(settingsRepository.save).toHaveBeenCalledWith('rest-1', { displayName: 'Northwind Bistro' });
  });
});