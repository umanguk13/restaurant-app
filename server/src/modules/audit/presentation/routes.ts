import { Request, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { validateRequest } from '../../../shared/validation/validation';
import { createAuthorizationMiddleware } from '../../authorization';
import { Capability } from '../../authorization/domain/capabilities';
import { auditListSchema, auditParamsSchema } from './validators';
import { createAuditControllers } from './controllers';

interface AuditRouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
}

function auditListCapability(req: Request): Capability {
  if (typeof req.query['outletId'] === 'string') {
    return { domain: 'audit', action: 'READ', scope: 'OUTLET' as const };
  }
  if (typeof req.query['restaurantId'] === 'string') {
    return { domain: 'audit', action: 'READ', scope: 'RESTAURANT' as const };
  }
  if (typeof req.query['workspaceId'] === 'string') {
    return { domain: 'audit', action: 'READ', scope: 'WORKSPACE' as const };
  }
  return { domain: 'audit', action: 'READ', scope: 'ORGANIZATION' as const };
}

function auditListScope(req: Request) {
  if (typeof req.query['outletId'] === 'string') {
    return { scopeType: 'OUTLET' as const, scopeId: req.query['outletId'] };
  }
  if (typeof req.query['restaurantId'] === 'string') {
    return { scopeType: 'RESTAURANT' as const, scopeId: req.query['restaurantId'] };
  }
  if (typeof req.query['workspaceId'] === 'string') {
    return { scopeType: 'WORKSPACE' as const, scopeId: req.query['workspaceId'] };
  }
  return { scopeType: 'ORGANIZATION' as const, scopeId: req.context?.organizationId ?? '' };
}

export function createAuditRouter(dependencies: AuditRouteDependencies): Router {
  const router = Router();
  const controllers = createAuditControllers(dependencies.databaseManager, dependencies.config);

  router.get('/audit-logs', controllers.authMiddleware, validateRequest({ query: auditListSchema }), createAuthorizationMiddleware(controllers.authorization, { capability: auditListCapability, resolveScope: auditListScope }), controllers.list);
  router.get('/audit-logs/:id', controllers.authMiddleware, validateRequest({ params: auditParamsSchema }), controllers.get);

  return router;
}
