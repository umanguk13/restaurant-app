import { randomUUID } from 'crypto';
import { RedisConnectionManager } from '../client/connection-manager';
import { RedisKeyBuilder } from '../keys/key-builder';
import { RedisUnavailableError } from '../client/errors';
import { sanitizeResponseMetadata } from '../serialization/json';
import { DistributedIdempotencyStore, IdempotencyBeginResult, IdempotencyScope } from '../contracts';
interface IdempotencyRecord { version: 1; fingerprint: string; status: 'PENDING' | 'COMPLETED'; ownerToken: string; createdAt: string; expiresAt: string; response?: unknown; }

const completeScript = "local v=redis.call('GET',KEYS[1]); if not v then return 0 end; local r=cjson.decode(v); if r.status~='PENDING' or r.ownerToken~=ARGV[1] then return 0 end; r.status='COMPLETED'; r.response=cjson.decode(ARGV[2]); redis.call('SET',KEYS[1],cjson.encode(r),'PX',ARGV[3]); return 1";
const failScript = "local v=redis.call('GET',KEYS[1]); if not v then return 0 end; local r=cjson.decode(v); if r.status~='PENDING' or r.ownerToken~=ARGV[1] then return 0 end; return redis.call('DEL',KEYS[1])";

export class RedisDistributedIdempotencyStore implements DistributedIdempotencyStore {
  constructor(private readonly redis: RedisConnectionManager, private readonly keys: RedisKeyBuilder, private readonly defaultTtlMs = 24 * 60 * 60_000) {}

  async begin<T = unknown>(scope: IdempotencyScope, fingerprint: string, ttlMs = this.defaultTtlMs): Promise<IdempotencyBeginResult<T>> {
    if (!fingerprint || !Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error('Idempotency fingerprint and positive TTL are required.');
    const key = this.keys.idempotency(scope.domain, scope.scope, scope.scopeId, scope.key);
    const ownerToken = randomUUID();
    const createdAt = new Date();
    const record: IdempotencyRecord = { version: 1, fingerprint, status: 'PENDING', ownerToken, createdAt: createdAt.toISOString(), expiresAt: new Date(createdAt.getTime() + ttlMs).toISOString() };
    try {
      const stored = await this.redis.execute('SET', (client) => client.set(key, JSON.stringify(record), { NX: true, PX: ttlMs }));
      if (stored === 'OK') { this.redis.metrics.increment('idempotencyStarts'); this.redis.logEvent('REDIS_IDEMPOTENCY_STARTED'); return { status: 'OWNER', ownerToken }; }
      const existing = await this.redis.execute('GET', (client) => client.get(key));
      if (!existing) return this.begin<T>(scope, fingerprint, ttlMs);
      const current = JSON.parse(existing) as IdempotencyRecord;
      if (current.fingerprint !== fingerprint) { this.redis.metrics.increment('idempotencyConflicts'); this.redis.logEvent('REDIS_IDEMPOTENCY_CONFLICT'); return { status: 'CONFLICT' }; }
      if (current.status === 'COMPLETED') { this.redis.metrics.increment('idempotencyReplays'); this.redis.logEvent('REDIS_IDEMPOTENCY_REPLAYED'); return { status: 'REPLAY', response: current.response as T }; }
      return { status: 'IN_PROGRESS' };
    } catch (error) {
      if (error instanceof RedisUnavailableError) throw error;
      throw new RedisUnavailableError('Redis idempotency check failed.');
    }
  }

  async get<T = unknown>(scope: IdempotencyScope): Promise<IdempotencyBeginResult<T> | null> {
    const key = this.keys.idempotency(scope.domain, scope.scope, scope.scopeId, scope.key);
    try {
      const value = await this.redis.execute('GET', (client) => client.get(key));
      if (!value) return null;
      const record = JSON.parse(value) as IdempotencyRecord;
      return record.status === 'COMPLETED' ? { status: 'REPLAY', response: record.response as T } : { status: 'IN_PROGRESS' };
    } catch { throw new RedisUnavailableError('Redis idempotency lookup failed.'); }
  }

  async complete(scope: IdempotencyScope, ownerToken: string, response: unknown, ttlMs = this.defaultTtlMs): Promise<boolean> {
    const key = this.keys.idempotency(scope.domain, scope.scope, scope.scopeId, scope.key);
    const safeResponse = sanitizeResponseMetadata(response);
    try {
      const result = await this.redis.execute('EVAL', (client) => client.eval(completeScript, { keys: [key], arguments: [ownerToken, JSON.stringify(safeResponse), String(ttlMs)] }));
      return Number(result) === 1;
    } catch { throw new RedisUnavailableError('Redis idempotency completion failed.'); }
  }

  async fail(scope: IdempotencyScope, ownerToken: string): Promise<boolean> {
    const key = this.keys.idempotency(scope.domain, scope.scope, scope.scopeId, scope.key);
    try { return Number(await this.redis.execute('EVAL', (client) => client.eval(failScript, { keys: [key], arguments: [ownerToken] }))) === 1; }
    catch { throw new RedisUnavailableError('Redis idempotency failure cleanup failed.'); }
  }

  async delete(scope: IdempotencyScope): Promise<boolean> {
    const key = this.keys.idempotency(scope.domain, scope.scope, scope.scopeId, scope.key);
    try { return await this.redis.execute('DEL', async (client) => (await client.del(key)) > 0); }
    catch { throw new RedisUnavailableError('Redis idempotency delete failed.'); }
  }
}
