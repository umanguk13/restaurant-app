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
import { SequelizeSettingsRepository } from '../infrastructure/repositories';
import { SettingsScope, SettingsScopeType } from '../domain/entities';
import { createSettingsControllers } from './controllers';
import { settingsKeyParamsSchema, settingsResetSchema, settingsScopeQuerySchema, settingsUpdateSchema } from './validators';

interface SettingsRouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
}

export function createSettingsRouter(dependencies: SettingsRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => {
      next(new AppError('DATABASE_ERROR', 'Settings module requires a configured database.', 503));
    };
    router.get('/settings', unavailable);
    router.put('/settings/:key', unavailable);
    router.post('/settings/:key/reset', unavailable);
    return router;
  }

  const organizations = new SequelizeOrganizationRepository();
  const workspaces = new SequelizeWorkspaceRepository();
  const restaurants = new SequelizeRestaurantRepository();
  const outlets = new SequelizeOutletRepository();
  const repository = new SequelizeSettingsRepository();
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService({
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations,
    workspaces,
    restaurants,
    outlets,
  });

  async function resolveScope(req: Request): Promise<SettingsScope | null> {
    const scopeType = (req.body?.scopeType ?? req.query['scopeType']) as SettingsScopeType;
    const scopeId = String(req.body?.scopeId ?? req.query['scopeId'] ?? '');
    if (scopeType === 'ORGANIZATION') {
      const organization = await organizations.findById(scopeId);
      return organization ? { scopeType, scopeId, organizationId: organization.id } : null;
    }
    if (scopeType === 'WORKSPACE') {
      const workspace = await workspaces.findById(scopeId);
      return workspace ? {
        scopeType, scopeId, organizationId: workspace.organizationId, workspaceId: workspace.id,
      } : null;
    }
    if (scopeType === 'RESTAURANT') {
      const restaurant = await restaurants.findById(scopeId);
      if (!restaurant) return null;
      const workspace = await workspaces.findById(restaurant.workspaceId);
      return workspace ? {
        scopeType, scopeId, organizationId: workspace.organizationId, workspaceId: workspace.id, restaurantId: restaurant.id,
      } : null;
    }
    if (scopeType === 'OUTLET') {
      const outlet = await outlets.findById(scopeId);
      if (!outlet) return null;
      const restaurant = await restaurants.findById(outlet.restaurantId);
      if (!restaurant) return null;
      const workspace = await workspaces.findById(restaurant.workspaceId);
      return workspace ? {
        scopeType, scopeId, organizationId: workspace.organizationId, workspaceId: workspace.id,
        restaurantId: restaurant.id, outletId: outlet.id,
      } : null;
    }
    return null;
  }

  const resolveAuthorizationScope = async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const scope = await resolveScope(req);
    return scope ? { scopeType: scope.scopeType, scopeId: scope.scopeId } : null;
  };
  const scopeAuthorization = (action: 'READ' | 'UPDATE') => createAuthorizationMiddleware(authorization, {
    capability: (req) => {
      const scopeType = (req.body?.scopeType ?? req.query['scopeType']) as SettingsScopeType;
      return { domain: 'settings', action, scope: scopeType };
    },
    resolveScope: resolveAuthorizationScope,
  });
  const controllers = createSettingsControllers(repository, resolveScope, sequelize);

  router.use(authMiddleware);
  router.get('/settings', validateRequest({ query: settingsScopeQuerySchema }), scopeAuthorization('READ'), controllers.list);
  router.put('/settings/:key', validateRequest({ params: settingsKeyParamsSchema, body: settingsUpdateSchema }), scopeAuthorization('UPDATE'), controllers.update);
  router.post('/settings/:key/reset', validateRequest({ params: settingsKeyParamsSchema, body: settingsResetSchema }), scopeAuthorization('UPDATE'), controllers.reset);

  return router;
}
