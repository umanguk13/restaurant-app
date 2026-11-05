import { createDistributedRateLimitMiddleware } from '../../src/middleware/rate-limit.middleware';
import { RateLimitService } from '../../src/infrastructure/redis/contracts';

describe('distributed rate limit middleware', () => {
  function invoke(input: Parameters<typeof createDistributedRateLimitMiddleware>[0], req: Record<string, unknown> = {}) {
    const headers: Record<string, string> = {};
    const res = { setHeader: jest.fn((key: string, value: string) => { headers[key.toLowerCase()] = value; }) };
    const next = jest.fn();
    createDistributedRateLimitMiddleware(input)(req as never, res as never, next);
    return { headers, next };
  }

  it('passes through when explicitly disabled', () => {
    const { headers, next } = invoke({ enabled: false, purpose: 'login', limit: 10, windowMs: 60000, identifier: () => 'ip' });
    expect(next).toHaveBeenCalledWith();
    expect(headers['ratelimit-status']).toBe('disabled');
  });

  it('fails closed when enabled without a provider or when Redis denies the request', async () => {
    const missing = invoke({ enabled: true, purpose: 'login', limit: 10, windowMs: 60000, identifier: () => 'ip' });
    expect(missing.next).toHaveBeenCalledWith(expect.objectContaining({ code: 'RATE_LIMITED', status: 429 }));

    const provider = { check: jest.fn().mockResolvedValue({ allowed: false, remaining: 0, resetAt: Date.now() + 2000 }) } as unknown as RateLimitService;
    const { headers, next } = invoke({ enabled: true, service: provider, purpose: 'login', limit: 10, windowMs: 60000, identifier: () => 'ip' });
    await new Promise((resolve) => setImmediate(resolve));
    expect(provider.check).toHaveBeenCalledWith('login', 'ip', 10, 60000);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'RATE_LIMITED', status: 429 }));
    expect(headers['retry-after']).toBeDefined();
  });
});
