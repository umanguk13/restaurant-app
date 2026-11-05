import { createLogger } from '../../src/shared/logger/logger';
import { RedisConnectionManager } from '../../src/infrastructure/redis/client/connection-manager';
import { RedisUnavailableError } from '../../src/infrastructure/redis/client/errors';
import { RedisCacheService } from '../../src/infrastructure/redis/cache/cache-service';
import { RedisKeyBuilder } from '../../src/infrastructure/redis/keys/key-builder';
import { deserializeCacheValue, sanitizeResponseMetadata, serializeCacheValue } from '../../src/infrastructure/redis/serialization/json';
import { RedisDistributedIdempotencyStore } from '../../src/infrastructure/redis/idempotency/store';
import { RedisDistributedLockService } from '../../src/infrastructure/redis/locks/distributed-lock';
import { RedisRateLimitService } from '../../src/infrastructure/redis/rate-limit/rate-limit-service';
import { AppConfig } from '../../src/config/app.config';

function config(): AppConfig {
  return { serviceName: 'test', serviceVersion: '1', environment: 'test', host: 'localhost', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: false, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 10, accessSecret: 'redis-test-access-secret-12345678901', refreshSecret: 'redis-test-refresh-secret-12345678901', issuer: 'test', audience: 'test', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: false, poolMax: 1, idleTimeoutMillis: 1000, connectionTimeoutMillis: 1000 }, redis: { enabled: false, host: '127.0.0.1', port: 6379, database: 0, connectTimeoutMs: 1000, commandTimeoutMs: 100, reconnectLimit: 1, idempotencyTtlMs: 86400000 } };
}

describe('Redis infrastructure contracts', () => {
  it('builds tenant-distinct keys and hashes caller idempotency/rate-limit identifiers', () => {
    const keys = new RedisKeyBuilder();
    const a = keys.cache('menu', 'restaurant', 'restaurant-a');
    const b = keys.cache('menu', 'restaurant', 'restaurant-b');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^restaurant:cache:menu:restaurant:[a-f0-9]{64}$/);
    expect(keys.idempotency('orders', 'restaurant', 'restaurant-a', 'caller-key')).not.toContain('caller-key');
    expect(keys.rateLimit('auth-ip', '203.0.113.4')).not.toContain('203.0.113.4');
    expect(() => keys.cache('menu', 'unknown-scope', 'bad key')).toThrow();
  });

  it('serializes objects deterministically with a version and filters sensitive metadata', () => {
    const first = serializeCacheValue({ z: 1, nested: { b: 2, a: 1 }, at: new Date('2026-01-01T00:00:00.000Z') });
    const second = serializeCacheValue({ at: new Date('2026-01-01T00:00:00.000Z'), nested: { a: 1, b: 2 }, z: 1 });
    expect(first).toBe(second);
    expect(deserializeCacheValue<{ z: number }>(first)).toEqual(expect.objectContaining({ z: 1 }));
    expect(deserializeCacheValue('not-json')).toBeNull();
    expect(() => serializeCacheValue(undefined)).toThrow('Undefined Redis values cannot be serialized.');
    expect(sanitizeResponseMetadata({ accessToken: 'token', nested: { giftCardCode: 'raw', status: 'OK' } })).toEqual({ nested: { status: 'OK' } });
  });

  it('falls back to the loader for cache reads and fails closed for distributed coordination while disabled', async () => {
    const redis = new RedisConnectionManager(config(), createLogger('test', 'test', 'silent'));
    await redis.start();
    const cache = new RedisCacheService(redis);
    const fallback = jest.fn().mockResolvedValue({ currency: 'USD' });
    await expect(cache.getOrSet('safe:key', fallback, 1000)).resolves.toEqual({ currency: 'USD' });
    expect(fallback).toHaveBeenCalledTimes(1);
    await expect(cache.set('safe:key', { currency: 'USD' }, 1000)).resolves.toBe(false);
    await expect(new RedisDistributedIdempotencyStore(redis, new RedisKeyBuilder()).begin({ domain: 'orders', scope: 'restaurant', scopeId: 'restaurant-a', key: 'key' }, 'fingerprint')).rejects.toBeInstanceOf(RedisUnavailableError);
    await expect(new RedisDistributedLockService(redis, new RedisKeyBuilder()).acquire({ domain: 'admin', scope: 'restaurant', scopeId: 'restaurant-a', resourceId: 'refresh', ttlMs: 1000 })).resolves.toBeNull();
    await expect(new RedisRateLimitService(redis, new RedisKeyBuilder()).check('auth-ip', 'ip', 5, 1000)).resolves.toMatchObject({ allowed: false, remaining: 0 });
    await redis.close();
  });
});
