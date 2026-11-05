import { NextFunction, Request, Response } from 'express';
import { ValidationError } from 'joi';
import { DatabaseError, ValidationError as SequelizeValidationError, UniqueConstraintError } from 'sequelize';
import { AppError } from '../shared/errors/app-error';
import { Logger } from 'pino';

function mapSequelizeError(error: unknown): AppError | null {
  if (error instanceof UniqueConstraintError) {
    return new AppError('RESOURCE_CONFLICT', 'A conflicting record already exists.', 409, { name: error.name });
  }

  if (error instanceof SequelizeValidationError) {
    return new AppError('VALIDATION_ERROR', 'Validation failed', 400, {
      fields: error.errors.reduce<Record<string, string[]>>((accumulator, item) => {
        const key = item.path ?? 'request';
        const messages = accumulator[key] ?? [];
        messages.push(item.message);
        accumulator[key] = messages;
        return accumulator;
      }, {}),
    });
  }

  if (error instanceof DatabaseError) {
    if ((error.parent as { code?: string })?.code === '23P01') {
      return new AppError('RESOURCE_CONFLICT', 'A conflicting record already exists.', 409, { name: error.name }, error);
    }
    return new AppError('DATABASE_ERROR', 'Database request failed.', 503, { name: error.name }, error);
  }

  if (error && typeof error === 'object' && 'type' in error && (error as { type?: unknown }).type === 'entity.too.large') {
    return new AppError('REQUEST_TOO_LARGE', 'Request body exceeds the configured limit.', 413);
  }

  return null;
}

export function createErrorMiddleware(logger: Logger, environment: 'development' | 'test' | 'staging' | 'production' = 'development') {
  return (error: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const requestId = req.requestId ?? req.header('x-request-id') ?? 'unknown';
    const correlationId = req.context?.correlationId ?? requestId;
    const productionLike = environment === 'production' || environment === 'staging';

    let appError: AppError;

    if (error instanceof AppError) {
      appError = error;
    } else if (error instanceof ValidationError) {
      appError = new AppError('VALIDATION_ERROR', 'Validation failed', 400, {
        fields: error.details.reduce<Record<string, string[]>>((accumulator, detail) => {
          const key = detail.path.join('.') || 'request';
          const messages = accumulator[key] ?? [];
          messages.push(detail.message);
          accumulator[key] = messages;
          return accumulator;
        }, {}),
      }, error);
    } else {
      appError = mapSequelizeError(error) ?? new AppError('INTERNAL_SERVER_ERROR', 'An unexpected error occurred.', 500, {}, error);
    }

    const message = productionLike && appError.status >= 500 ? (appError.status === 503 ? 'Service temporarily unavailable.' : 'An unexpected error occurred.') : appError.message;
    if (appError.status >= 500) {
      logger.error(productionLike ? { requestId, correlationId, status: appError.status, errorCode: appError.code } : { err: error, requestId, correlationId, status: appError.status, errorCode: appError.code }, message);
    } else {
      logger.warn(productionLike ? { requestId, correlationId, status: appError.status, errorCode: appError.code } : { err: error, requestId, correlationId, status: appError.status, errorCode: appError.code }, productionLike ? 'Request failed' : message);
    }

    res.status(appError.status).json({
      error: {
        code: appError.code,
        message,
        details: productionLike ? {} : appError.details ?? {},
        requestId,
        correlationId,
      },
      requestId,
      correlationId,
    });
  };
}