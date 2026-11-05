import { NextFunction, Request, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import { createRestaurantAdminControllers } from './controllers';
import { notificationSettingsParamsSchema, notificationSettingsSchema, outletSettingsParamsSchema, outletSettingsSchema, restaurantSettingsParamsSchema, restaurantSettingsSchema } from './validators';
import { CacheService } from '../../../infrastructure/redis/cache/cache-service';

function restaurantScopeFromParam(restaurants: SequelizeRestaurantRepository) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const restaurant = await restaurants.findById(req.params['restaurantId']);
    return restaurant ? { scopeType: 'RESTAURANT', scopeId: restaurant.id } : null;
  };
}

function outletScopeFromParam(outlets: SequelizeOutletRepository) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const outlet = await outlets.findById(req.params['outletId']);
    return outlet ? { scopeType: 'OUTLET', scopeId: outlet.id } : null;
  };
}

interface RestaurantAdminRouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
  cacheService?: CacheService;
}

export function createRestaurantAdminRouter(dependencies: RestaurantAdminRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => {
      next(new AppError('DATABASE_ERROR', 'Restaurant administration module requires a configured database.', 503));
    };

    router.get('/restaurants/:restaurantId/settings', unavailable);
    router.put('/restaurants/:restaurantId/settings', unavailable);
    router.get('/restaurants/:restaurantId/settings/notifications', unavailable);
    router.put('/restaurants/:restaurantId/settings/notifications', unavailable);
    router.get('/outlets/:outletId/settings', unavailable);
    router.put('/outlets/:outletId/settings', unavailable);
    return router;
  }

  const restaurants = new SequelizeRestaurantRepository();
  const outlets = new SequelizeOutletRepository();
  const controllers = createRestaurantAdminControllers({ restaurants, outlets }, dependencies.cacheService);
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService({
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants,
    outlets,
  });

  router.use(authMiddleware);

  router.get('/restaurants/:restaurantId/settings', validateRequest({ params: restaurantSettingsParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'settings', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScopeFromParam(restaurants) }), controllers.getRestaurantSettings);
  router.put('/restaurants/:restaurantId/settings', validateRequest({ params: restaurantSettingsParamsSchema, body: restaurantSettingsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'settings', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: restaurantScopeFromParam(restaurants) }), controllers.saveRestaurantSettings);

  router.get('/restaurants/:restaurantId/settings/notifications', validateRequest({ params: notificationSettingsParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'settings', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScopeFromParam(restaurants) }), controllers.getNotificationSettings);
  router.put('/restaurants/:restaurantId/settings/notifications', validateRequest({ params: notificationSettingsParamsSchema, body: notificationSettingsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'settings', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: restaurantScopeFromParam(restaurants) }), controllers.saveNotificationSettings);

  router.get('/outlets/:outletId/settings', validateRequest({ params: outletSettingsParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'settings', action: 'READ', scope: 'OUTLET' }, resolveScope: outletScopeFromParam(outlets) }), controllers.getOutletSettings);
  router.put('/outlets/:outletId/settings', validateRequest({ params: outletSettingsParamsSchema, body: outletSettingsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'settings', action: 'UPDATE', scope: 'OUTLET' }, resolveScope: outletScopeFromParam(outlets) }), controllers.saveOutletSettings);

  return router;
}