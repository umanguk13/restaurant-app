import { Transaction } from 'sequelize';
import { UUID, NotificationSettings, NotificationSettingsUpdateInput, OutletSettings, OutletSettingsUpdateInput, RestaurantSettings, RestaurantSettingsUpdateInput } from './entities';

export interface RestaurantSettingsRepository {
  findByRestaurantId(restaurantId: UUID, transaction?: Transaction | null): Promise<RestaurantSettings | null>;
  save(restaurantId: UUID, input: RestaurantSettingsUpdateInput): Promise<RestaurantSettings>;
}

export interface OutletSettingsRepository {
  findByOutletId(outletId: UUID, transaction?: Transaction | null): Promise<OutletSettings | null>;
  save(outletId: UUID, input: OutletSettingsUpdateInput): Promise<OutletSettings>;
}

export interface NotificationSettingsRepository {
  findByRestaurantId(restaurantId: UUID, transaction?: Transaction | null): Promise<NotificationSettings | null>;
  save(restaurantId: UUID, input: NotificationSettingsUpdateInput): Promise<NotificationSettings>;
}