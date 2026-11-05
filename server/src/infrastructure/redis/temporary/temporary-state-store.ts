import { RedisCacheService } from '../cache/cache-service';
import { RedisKeyBuilder } from '../keys/key-builder';
import { TemporaryStateStore } from '../contracts';

export class RedisTemporaryStateStore implements TemporaryStateStore {
  constructor(private readonly cache: RedisCacheService, private readonly keys: RedisKeyBuilder) {}
  get<T>(purpose: string, scope: string, scopeId: string, identifier: string): Promise<T | null> { return this.cache.get<T>(this.keys.temporary(purpose, scope, scopeId, identifier)); }
  set<T>(purpose: string, scope: string, scopeId: string, identifier: string, value: T, ttlMs: number): Promise<boolean> { return this.cache.set(this.keys.temporary(purpose, scope, scopeId, identifier), value, ttlMs); }
  delete(purpose: string, scope: string, scopeId: string, identifier: string): Promise<boolean> { return this.cache.delete(this.keys.temporary(purpose, scope, scopeId, identifier)); }
}
