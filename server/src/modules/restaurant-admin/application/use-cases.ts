import { AppError } from '../../../shared/errors/app-error';
import { RestaurantRepository, OutletRepository } from '../../tenancy/domain/repositories';
import { NotificationSettingsRepository, OutletSettingsRepository, RestaurantSettingsRepository } from '../domain/repositories';
import { NotificationSettings, NotificationSettingsUpdateInput, OutletSettings, OutletSettingsUpdateInput, RestaurantSettings, RestaurantSettingsUpdateInput, UUID } from '../domain/entities';

function notFound(resource: string): AppError {
  return new AppError('NOT_FOUND', `${resource} not found`, 404);
}

function validationError(resource: string): AppError {
  return new AppError('VALIDATION_ERROR', `${resource} does not exist`, 400);
}

export function createRestaurantSettingsUseCases(repository: RestaurantSettingsRepository, restaurants: RestaurantRepository) {
  return {
    get: async (restaurantId: UUID): Promise<RestaurantSettings> => {
      const record = await repository.findByRestaurantId(restaurantId);
      if (!record) throw notFound('Restaurant settings');
      return record;
    },
    save: async (restaurantId: UUID, input: RestaurantSettingsUpdateInput): Promise<RestaurantSettings> => {
      const restaurant = await restaurants.findById(restaurantId);
      if (!restaurant) throw validationError('Restaurant');
      return repository.save(restaurantId, input);
    },
  };
}

export function createOutletSettingsUseCases(repository: OutletSettingsRepository, outlets: OutletRepository) {
  return {
    get: async (outletId: UUID): Promise<OutletSettings> => {
      const record = await repository.findByOutletId(outletId);
      if (!record) throw notFound('Outlet settings');
      return record;
    },
    save: async (outletId: UUID, input: OutletSettingsUpdateInput): Promise<OutletSettings> => {
      const outlet = await outlets.findById(outletId);
      if (!outlet) throw validationError('Outlet');
      return repository.save(outletId, input);
    },
  };
}

export function createNotificationSettingsUseCases(repository: NotificationSettingsRepository, restaurants: RestaurantRepository) {
  return {
    get: async (restaurantId: UUID): Promise<NotificationSettings> => {
      const record = await repository.findByRestaurantId(restaurantId);
      if (!record) throw notFound('Notification settings');
      return record;
    },
    save: async (restaurantId: UUID, input: NotificationSettingsUpdateInput): Promise<NotificationSettings> => {
      const restaurant = await restaurants.findById(restaurantId);
      if (!restaurant) throw validationError('Restaurant');
      return repository.save(restaurantId, input);
    },
  };
}