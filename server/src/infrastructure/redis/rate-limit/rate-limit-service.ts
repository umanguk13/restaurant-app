import { RedisConnectionManager } from '../client/connection-manager';
import { RedisKeyBuilder } from '../keys/key-builder';
import { RateLimitResult, RateLimitService } from '../contracts';

const incrementWindowScript = "local count=redis.call('INCR',KEYS[1]); if count==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return {count,redis.call('PTTL',KEYS[1])}";
export class RedisRateLimitService implements RateLimitService {
  constructor(private readonly redis: RedisConnectionManager, private readonly keys: RedisKeyBuilder) {}

  async check(purpose: string, identifier: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    if (!Number.isInteger(limit) || limit < 1 || !Number.isFinite(windowMs) || windowMs <= 0) throw new Error('Rate limit and window must be positive.');
    const now = Date.now();
    const key = this.keys.rateLimit(purpose, identifier);
    try {
      const result = await this.redis.execute('EVAL', (client) => client.eval(incrementWindowScript, { keys: [key], arguments: [String(windowMs)] })) as number[];
      const count = Number(result[0]);
      const ttl = Math.max(0, Number(result[1]));
      const allowed = count <= limit;
      if (!allowed) { this.redis.metrics.increment('rateLimitedRequests'); this.redis.logEvent('REDIS_RATE_LIMITED'); }
      return { allowed, remaining: Math.max(0, limit - count), resetAt: now + ttl };
    } catch {
      this.redis.metrics.increment('rateLimitedRequests');
      this.redis.logEvent('REDIS_COMMAND_FAILED');
      return { allowed: false, remaining: 0, resetAt: now + windowMs };
    }
  }
}
