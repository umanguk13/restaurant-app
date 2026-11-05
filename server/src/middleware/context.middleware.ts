import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { AppError } from '../shared/errors/app-error';
import { normalizeContextValue, RequestContext } from '../shared/http/request-context';

export function contextMiddleware(req: Request, _res: Response, next: NextFunction): void {
    const incomingCorrelationId = req.header('x-correlation-id');
    const correlationPattern = /^[A-Za-z0-9._:-]{1,128}$/;
    if (incomingCorrelationId !== undefined && !correlationPattern.test(incomingCorrelationId)) {
      next(new AppError('VALIDATION_ERROR', 'Invalid correlation ID.', 400, { headers: ['correlationId'] }));
      return;
    }
    const correlationId = incomingCorrelationId ?? randomUUID();
    _res.setHeader('X-Correlation-Id', correlationId);
    const traceParent = req.header('traceparent');
    const traceMatch = traceParent ? /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i.exec(traceParent) : null;
  const invalidHeaders: string[] = [];

  const organizationId = normalizeContextValue(req.header('x-organization-id'));
  const workspaceId = normalizeContextValue(req.header('x-workspace-id'));
  const restaurantId = normalizeContextValue(req.header('x-restaurant-id'));
  const outletId = normalizeContextValue(req.header('x-outlet-id'));

  const headerChecks: Array<[string, string | undefined, string | undefined]> = [
    ['organizationId', req.header('x-organization-id') ?? undefined, organizationId],
    ['workspaceId', req.header('x-workspace-id') ?? undefined, workspaceId],
    ['restaurantId', req.header('x-restaurant-id') ?? undefined, restaurantId],
    ['outletId', req.header('x-outlet-id') ?? undefined, outletId],
  ];

  for (const [name, rawValue, parsedValue] of headerChecks) {
    if (rawValue && !parsedValue) {
      invalidHeaders.push(name);
    }
  }

  if (invalidHeaders.length > 0) {
    next(new AppError('VALIDATION_ERROR', 'Invalid context header value', 400, { headers: invalidHeaders }));
    return;
  }

  const context: RequestContext = {
    requestId: req.requestId ?? req.header('x-request-id') ?? 'unknown',
    correlationId,
    organizationId,
    workspaceId,
    restaurantId,
    outletId,
    ...(traceMatch && !/^0+$/.test(traceMatch[1]) && !/^0+$/.test(traceMatch[2]) ? { traceId: traceMatch[1].toLowerCase(), spanId: traceMatch[2].toLowerCase() } : {}),
  };

  req.context = context;
  next();
}