import { Request, Response, NextFunction } from 'express';
export { authenticate, authorizeRoles } from './auth.middleware';
export { validate } from './validation.middleware';

/**
 * Logger Middleware
 * Logs incoming requests
 */
export const logger = (req: Request, res: Response, next: NextFunction): void => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
};
