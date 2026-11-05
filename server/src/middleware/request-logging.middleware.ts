import { NextFunction, Request, Response } from 'express';
import { Logger } from 'pino';
import { ApplicationMetrics } from '../infrastructure/observability/metrics';

export function createRequestLoggingMiddleware(logger: Logger, metrics?: ApplicationMetrics) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startedAt = process.hrtime.bigint();

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const routePath = typeof req.route?.path === 'string' ? `${req.baseUrl}${req.route.path}` : 'unmatched';
      metrics?.recordHttp(req.method, routePath, res.statusCode, durationMs);
      logger.info(
        {
          requestId: req.requestId,
          correlationId: req.context?.correlationId,
          traceId: req.context?.traceId,
          spanId: req.context?.spanId,
          method: req.method,
          route: routePath,
          statusCode: res.statusCode,
          durationMs: Number(durationMs.toFixed(2)),
          organizationId: req.context?.organizationId,
          workspaceId: req.context?.workspaceId,
          restaurantId: req.context?.restaurantId,
          outletId: req.context?.outletId,
          userId: req.context?.authenticatedUserId,
        },
        'request completed',
      );
    });

    next();
  };
}