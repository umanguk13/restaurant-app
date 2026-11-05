import { createHash } from 'crypto';
import { RedisConnectionManager } from '../client/connection-manager';
import { RedisDistributedLockService } from '../locks/distributed-lock';
import { deserializeCacheValue, serializeCacheValue } from '../serialization/json';

export interface CacheService {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlMs: number): Promise<boolean>;
  delete(key: string): Promise<boolean>;
  exists(key: string): Promise<boolean>;
  getOrSet<T>(key: string, loader: () => Promise<T>, ttlMs: number): Promise<T>;
  invalidateByKey(key: string): Promise<boolean>;
}

export class RedisCacheService implements CacheService {
  constructor(private readonly redis: RedisConnectionManager, private readonly refreshLocks?: RedisDistributedLockService) {}

  async get<T>(key: string): Promise<T | null> {
    try {
      const serialized = await this.redis.execute('GET', (client) => client.get(key));
      if (serialized === null) { this.redis.metrics.increment('cacheMisses'); this.redis.logEvent('REDIS_CACHE_MISS'); return null; }
      const value = deserializeCacheValue<T>(serialized);
      if (value === null) {
        this.redis.metrics.increment('cacheErrors');
        await this.delete(key);
        return null;
      }
      this.redis.metrics.increment('cacheHits');
      this.redis.logEvent('REDIS_CACHE_HIT');
      return value;
    } catch {
      this.redis.metrics.increment('cacheMisses');
      this.redis.metrics.increment('cacheErrors');
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<boolean> {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error('Redis cache TTL must be a positive finite number.');
    try {
      const serialized = serializeCacheValue(value);
      await this.redis.execute('SET', (client) => client.set(key, serialized, { PX: ttlMs }));
      return true;
    } catch {
      this.redis.metrics.increment('cacheErrors');
      return false;
    }
  }

  async delete(key: string): Promise<boolean> {
    try { return await this.redis.execute('DEL', async (client) => (await client.del(key)) > 0); }
    catch { this.redis.metrics.increment('cacheErrors'); return false; }
  }

  async exists(key: string): Promise<boolean> {
    try { return await this.redis.execute('EXISTS', async (client) => (await client.exists(key)) > 0); }
    catch { this.redis.metrics.increment('cacheErrors'); return false; }
  }

  async getOrSet<T>(key: string, loader: () => Promise<T>, ttlMs: number): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const lock = await this.refreshLocks?.acquire({ domain: 'cache-refresh', scope: 'restaurant', scopeId: 'platform', resourceId: createHash('sha256').update(key).digest('hex'), ttlMs: 5000 });
    if (!lock && this.refreshLocks && this.redis.health().status === 'READY') {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        const cachedAfterWait = await this.get<T>(key);
        if (cachedAfterWait !== null) return cachedAfterWait;
      }
    }
    try {
      if (lock) {
        const cachedAfterLock = await this.get<T>(key);
        if (cachedAfterLock !== null) return cachedAfterLock;
      }
      const loaded = await loader();
      if (loaded !== null && loaded !== undefined) await this.set(key, loaded, ttlMs);
      return loaded;
    } finally {
      if (lock) {
        try { await lock.release(); } catch { /* A cache refresh lock cannot invalidate a successfully loaded source value. */ }
      }
    }
  }

  async invalidateByKey(key: string): Promise<boolean> { return this.delete(key); }
}
