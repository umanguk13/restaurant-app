import { Transaction } from 'sequelize';
import { OutletSettingsRepository, NotificationSettingsRepository, RestaurantSettingsRepository } from '../../../modules/restaurant-admin/domain/repositories';
import { NotificationSettings, NotificationSettingsUpdateInput, OutletSettings, OutletSettingsUpdateInput, RestaurantSettings, RestaurantSettingsUpdateInput, UUID } from '../../../modules/restaurant-admin/domain/entities';
import { CacheService } from './cache-service';
import { REDIS_TTL_MS } from './ttl';
import { RedisKeyBuilder } from '../keys/key-builder';

export class CachedRestaurantSettingsRepository implements RestaurantSettingsRepository {
  constructor(private readonly source: RestaurantSettingsRepository, private readonly cache: CacheService, private readonly keys: RedisKeyBuilder) {}
  findByRestaurantId(id: UUID, transaction?: Transaction | null): Promise<RestaurantSettings | null> {
    if (transaction) return this.source.findByRestaurantId(id, transaction);
    return this.cache.getOrSet(this.keys.cache('restaurant-settings', 'restaurant', id), () => this.source.findByRestaurantId(id), REDIS_TTL_MS.SETTINGS);
  }
  async save(id: UUID, input: RestaurantSettingsUpdateInput): Promise<RestaurantSettings> {
    const result = await this.source.save(id, input);
    await this.cache.invalidateByKey(this.keys.cache('restaurant-settings', 'restaurant', id));
    return result;
  }
}

export class CachedOutletSettingsRepository implements OutletSettingsRepository {
  constructor(private readonly source: OutletSettingsRepository, private readonly cache: CacheService, private readonly keys: RedisKeyBuilder) {}
  findByOutletId(id: UUID, transaction?: Transaction | null): Promise<OutletSettings | null> {
    if (transaction) return this.source.findByOutletId(id, transaction);
    return this.cache.getOrSet(this.keys.cache('outlet-settings', 'outlet', id), () => this.source.findByOutletId(id), REDIS_TTL_MS.SETTINGS);
  }
  async save(id: UUID, input: OutletSettingsUpdateInput): Promise<OutletSettings> {
    const result = await this.source.save(id, input);
    await this.cache.invalidateByKey(this.keys.cache('outlet-settings', 'outlet', id));
    return result;
  }
}

export class CachedNotificationSettingsRepository implements NotificationSettingsRepository {
  constructor(private readonly source: NotificationSettingsRepository, private readonly cache: CacheService, private readonly keys: RedisKeyBuilder) {}
  findByRestaurantId(id: UUID, transaction?: Transaction | null): Promise<NotificationSettings | null> {
    if (transaction) return this.source.findByRestaurantId(id, transaction);
    return this.cache.getOrSet(this.keys.cache('notification-settings', 'restaurant', id), () => this.source.findByRestaurantId(id), REDIS_TTL_MS.SETTINGS);
  }
  async save(id: UUID, input: NotificationSettingsUpdateInput): Promise<NotificationSettings> {
    const result = await this.source.save(id, input);
    await this.cache.invalidateByKey(this.keys.cache('notification-settings', 'restaurant', id));
    return result;
  }
}
