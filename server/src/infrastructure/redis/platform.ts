import { AppConfig } from '../../config/app.config';
import { Logger } from 'pino';
import { RedisCacheService } from './cache/cache-service';
import { RedisConnectionManager } from './client/connection-manager';
import { RedisDistributedIdempotencyStore } from './idempotency/store';
import { RedisDistributedLockService } from './locks/distributed-lock';
import { RedisRateLimitService } from './rate-limit/rate-limit-service';
import { redisKeys } from './keys/key-builder';
import { RedisTemporaryStateStore } from './temporary/temporary-state-store';
import { RedisHealth } from './client/connection-manager';
import { RedisMetricsSnapshot } from './client/metrics';

export type RedisPlatformDiagnostics = RedisHealth & RedisMetricsSnapshot;

export class RedisPlatform {
  readonly connection: RedisConnectionManager;
  readonly cache: RedisCacheService;
  readonly idempotency: RedisDistributedIdempotencyStore;
  readonly locks: RedisDistributedLockService;
  readonly rateLimit: RedisRateLimitService;
  readonly temporaryState: RedisTemporaryStateStore;

  constructor(config: AppConfig, logger: Logger) {
    this.connection = new RedisConnectionManager(config, logger);
    this.locks = new RedisDistributedLockService(this.connection, redisKeys);
    this.cache = new RedisCacheService(this.connection, this.locks);
    this.idempotency = new RedisDistributedIdempotencyStore(this.connection, redisKeys, config.redis?.idempotencyTtlMs ?? 24 * 60 * 60_000);
    this.rateLimit = new RedisRateLimitService(this.connection, redisKeys);
    this.temporaryState = new RedisTemporaryStateStore(this.cache, redisKeys);
  }

  start(): Promise<void> { return this.connection.start(); }
  close(): Promise<void> { return this.connection.close(); }
  health() { return this.connection.health(); }
  diagnostics(): RedisPlatformDiagnostics { return { ...this.connection.health(), ...this.connection.metricsSnapshot() }; }
}
