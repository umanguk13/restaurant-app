import { Request, Response, NextFunction } from 'express';

/**
 * Utility functions
 */

/**
 * Format response success
 */
export const successResponse = (data: any, message = 'Success') => {
  return {
    success: true,
    message,
    data
  };
};

/**
 * Format response error
 */
export const errorResponse = (message = 'Error', error?: any) => {
  return {
    success: false,
    message,
    error
  };
};

/**
 * Async handler wrapper for express routes
 */
export const asyncHandler = (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Safely extract companyId from request sources (user, headers, query, body)
 */
export const extractCompanyId = (req: Request): number | undefined => {
  const isSuperAdmin = req.user?.role_name === 'SUPER_ADMIN';

  const sources = [
    ...(isSuperAdmin ? [] : [req.user?.company_id]),
    req.headers['x-company-id'],
    req.query['company_id'],
    req.body?.company_id,
  ];

  for (const source of sources) {
    if (source !== undefined && source !== null && source !== '') {
      const num = Number(source);
      if (Number.isInteger(num) && num > 0) {
        return num;
      }
    }
  }
  return undefined;
};
