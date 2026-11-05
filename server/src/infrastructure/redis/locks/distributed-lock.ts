import { randomUUID } from 'crypto';
import { RedisConnectionManager } from '../client/connection-manager';
import { RedisKeyBuilder } from '../keys/key-builder';
import { DistributedLock, DistributedLockService } from '../contracts';

const releaseScript = "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end";
export class RedisDistributedLockService implements DistributedLockService {
  constructor(private readonly redis: RedisConnectionManager, private readonly keys: RedisKeyBuilder) {}

  async acquire(input: { domain: string; scope: string; scopeId: string; resourceId: string; ttlMs: number }): Promise<DistributedLock | null> {
    if (!Number.isFinite(input.ttlMs) || input.ttlMs <= 0 || input.ttlMs > 30_000) throw new Error('Redis lock TTL must be between 1 and 30000 milliseconds.');
    const key = this.keys.lock(input.domain, input.scope, input.scopeId, input.resourceId);
    const token = randomUUID();
    try {
      const result = await this.redis.execute('SET', (client) => client.set(key, token, { NX: true, PX: input.ttlMs }));
      if (result !== 'OK') { this.redis.metrics.increment('lockFailures'); this.redis.logEvent('REDIS_LOCK_FAILED'); return null; }
      this.redis.metrics.increment('lockAcquisitions');
      this.redis.logEvent('REDIS_LOCK_ACQUIRED');
      return { key, token, release: async () => {
        try {
          const released = Number(await this.redis.execute('EVAL', (client) => client.eval(releaseScript, { keys: [key], arguments: [token] }))) === 1;
          if (released) this.redis.logEvent('REDIS_LOCK_RELEASED');
          else this.redis.metrics.increment('lockFailures');
          return released;
        } catch {
          this.redis.metrics.increment('lockFailures');
          this.redis.logEvent('REDIS_LOCK_FAILED');
          throw new Error('Redis lock release failed.');
        }
      } };
    } catch {
      this.redis.metrics.increment('lockFailures');
      this.redis.logEvent('REDIS_LOCK_FAILED');
      return null;
    }
  }
}
