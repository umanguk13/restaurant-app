import { NextFunction, Request, Response, RequestHandler } from 'express';
import { RateLimitService } from '../infrastructure/redis/contracts';
import { AppError } from '../shared/errors/app-error';

export function createDistributedRateLimitMiddleware(input: {
  enabled: boolean;
  service?: RateLimitService;
  purpose: string;
  limit: number;
  windowMs: number;
  identifier: (req: Request) => string;
}): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('RateLimit-Policy', `${input.limit};w=${Math.ceil(input.windowMs / 1000)}`);
    if (!input.enabled) { res.setHeader('RateLimit-Status', 'disabled'); next(); return; }
    if (!input.service) { res.setHeader('Retry-After', '1'); next(new AppError('RATE_LIMITED', 'Request rate limit is unavailable.', 429, { retryAfterSeconds: 1 })); return; }
    void input.service.check(input.purpose, input.identifier(req) || 'unknown', input.limit, input.windowMs).then((result) => {
      res.setHeader('RateLimit-Limit', String(input.limit));
      res.setHeader('RateLimit-Remaining', String(result.remaining));
      res.setHeader('RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
      if (!result.allowed) {
        const retryAfterSeconds = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retryAfterSeconds));
        next(new AppError('RATE_LIMITED', 'Too many requests. Please try again later.', 429, { retryAfterSeconds }));
        return;
      }
      next();
    }).catch(() => {
      res.setHeader('Retry-After', '1');
      next(new AppError('RATE_LIMITED', 'Request rate limit is temporarily unavailable.', 429, { retryAfterSeconds: 1 }));
    });
  };
}
