import { NextFunction, Request, Response } from 'express';
import { AppError } from '../shared/errors/app-error';

export function notFoundMiddleware(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError('NOT_FOUND', 'Route not found.', 404));
}