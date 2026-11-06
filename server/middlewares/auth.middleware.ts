import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authorizationHeader = req.headers.authorization;
  const token = authorizationHeader?.startsWith('Bearer ')
    ? authorizationHeader.slice(7)
    : undefined;

  if (!token) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  try {
    req.user = jwt.verify(token, config.jwt.secret) as Request['user'];

    const companyHeader = req.headers['x-company-id'];
    const companyId = Array.isArray(companyHeader) ? Number(companyHeader[0]) : Number(companyHeader);
    if (req.user?.role_name === 'SUPER_ADMIN' && Number.isInteger(companyId) && companyId > 0) {
      req.user = {
        ...req.user,
        company_id: companyId,
      };
    }

    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

export function authorizeRoles(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    if (!allowedRoles.includes(req.user.role_name)) {
      res.status(403).json({ success: false, message: 'Forbidden' });
      return;
    }

    next();
  };
}