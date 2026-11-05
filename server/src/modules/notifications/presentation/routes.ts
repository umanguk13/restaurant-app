import { NextFunction, Request, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { OutletModel } from '../../tenancy/infrastructure/models';
import { NotificationActor } from '../domain/entities';
import { createNotificationsControllers } from './controllers';
import { createBulkNotificationSchema, createNotificationSchema, notificationIdSchema, notificationListSchema, outletFilterSchema } from './validators';
import { validateRequest } from '../../../shared/validation/validation';

function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<void>) { return (req: Request, res: Response, next: NextFunction): void => { void handler(req, res, next).catch(next); }; }
function authDependencies() { return { users: new SequelizeAuthUserRepository(), assignments: new SequelizeUserRoleAssignmentRepository(), rolePermissions: new SequelizeRolePermissionRepository(), organizations: new SequelizeOrganizationRepository(), workspaces: new SequelizeWorkspaceRepository(), restaurants: new SequelizeRestaurantRepository(), outlets: new SequelizeOutletRepository() }; }
function restaurantScope(req: Request): AuthorizationScopeRef | null { return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null; }
function notificationScope(req: Request): AuthorizationScopeRef | null {
  if (req.context?.outletId) return { scopeType: 'OUTLET', scopeId: req.context.outletId };
  return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null;
}

export function createNotificationsRouter(deps: { config: AppConfig; databaseManager: DatabaseManager }): Router {
  const router = Router();
  const sequelize = deps.databaseManager.connect();
  if (!sequelize) {
    router.use('/notifications', (_req, _res, next) => next(new AppError('DATABASE_ERROR', 'Notifications requires a configured database.', 503)));
    return router;
  }
  const { authMiddleware } = buildAuthSecurity(deps.config, deps.databaseManager);
  const authorization = createAuthorizationService(authDependencies());
  const controllers = createNotificationsControllers(deps);
  router.use('/notifications', authMiddleware);

  const capability = (action: 'READ' | 'CREATE' | 'UPDATE' | 'DISMISS' | 'READ_ALL' | 'DELETE') => {
    const resolveScope = (req: Request): AuthorizationScopeRef | null => action === 'CREATE'
      ? (req.body?.outletId ? { scopeType: 'OUTLET', scopeId: req.body.outletId } : restaurantScope(req))
      : notificationScope(req);
    return { capability: (req: Request) => ({ domain: 'notifications', action, scope: resolveScope(req)?.scopeType ?? 'RESTAURANT' }), resolveScope };
  };
  const visibleOutlets = asyncRoute(async (req, _res, next) => {
    const restaurantId = req.context?.restaurantId;
    const userId = req.context?.authenticatedUserId;
    const organizationId = req.context?.organizationId;
    const sessionId = req.context?.sessionId;
    if (!restaurantId || !userId || !organizationId || !sessionId) throw new AppError('UNAUTHORIZED', 'Authentication is required.', 401);
    const all = await OutletModel.findAll({ where: { restaurantId, status: 'ACTIVE' }, attributes: ['id'] });
    const identity = { userId, organizationId, sessionId, status: 'ACTIVE' as const, issuedAt: new Date(), expiresAt: new Date(Date.now() + 60000) };
    const restaurantRead = await authorization.can(identity, { domain: 'notifications', action: 'READ', scope: 'RESTAURANT' }, { scopeType: 'RESTAURANT', scopeId: restaurantId });
    req.canReadRestaurantNotifications = restaurantRead.allowed;
    const allowed = await Promise.all(all.map(async (outlet) => {
      const result = await authorization.can(identity, { domain: 'notifications', action: 'READ', scope: 'OUTLET' }, { scopeType: 'OUTLET', scopeId: outlet.id });
      return result.allowed ? outlet.id : null;
    }));
    req.visibleNotificationOutletIds = allowed.filter((id): id is string => id !== null);
    next();
  });

  router.get('/notifications', validateRequest({ query: notificationListSchema }), createAuthorizationMiddleware(authorization, capability('READ')), visibleOutlets, asyncRoute(controllers.list));
  router.get('/notifications/unread-count', validateRequest({ query: outletFilterSchema }), createAuthorizationMiddleware(authorization, capability('READ')), visibleOutlets, asyncRoute(controllers.unreadCount));
  router.get('/notifications/:id', validateRequest({ params: notificationIdSchema }), createAuthorizationMiddleware(authorization, capability('READ')), visibleOutlets, asyncRoute(controllers.get));
  router.post('/notifications', validateRequest({ body: createNotificationSchema }), createAuthorizationMiddleware(authorization, capability('CREATE')), asyncRoute(controllers.create));
  router.post('/notifications/bulk', validateRequest({ body: createBulkNotificationSchema }), createAuthorizationMiddleware(authorization, capability('CREATE')), asyncRoute(controllers.createForUsers));
  router.post('/notifications/read-all', validateRequest({ query: outletFilterSchema }), createAuthorizationMiddleware(authorization, capability('READ_ALL')), visibleOutlets, asyncRoute(controllers.readAll));
  router.post('/notifications/:id/read', validateRequest({ params: notificationIdSchema }), createAuthorizationMiddleware(authorization, capability('UPDATE')), visibleOutlets, asyncRoute(controllers.read));
  router.post('/notifications/:id/dismiss', validateRequest({ params: notificationIdSchema }), createAuthorizationMiddleware(authorization, capability('DISMISS')), visibleOutlets, asyncRoute(controllers.dismiss));
  return router;
}

declare global {
  namespace Express {
    interface Request { visibleNotificationOutletIds?: string[]; canReadRestaurantNotifications?: boolean; }
  }
}
