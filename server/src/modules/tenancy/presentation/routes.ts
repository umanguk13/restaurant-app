import { NextFunction, Request, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { Capability, createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import {
  organizationCreateSchema,
  organizationListSchema,
  organizationParamsSchema,
  organizationUpdateSchema,
  outletCreateSchema,
  outletListSchema,
  outletParamsSchema,
  outletUpdateSchema,
  restaurantCreateSchema,
  restaurantListSchema,
  restaurantParamsSchema,
  restaurantUpdateSchema,
  workspaceCreateSchema,
  workspaceListSchema,
  workspaceParamsSchema,
  workspaceUpdateSchema,
} from './validators';
import { createTenancyControllers } from './controllers';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../infrastructure/repositories';

function createTenancyRepositories() {
  return {
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
}

function createTenancyAuthorizationDependencies() {
  return {
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
}

function organizationScope(req: Request): AuthorizationScopeRef | null {
  return req.context?.organizationId ? { scopeType: 'ORGANIZATION', scopeId: req.context.organizationId } : null;
}

function organizationScopeFromParam(repositories: ReturnType<typeof createTenancyRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const organization = await repositories.organizations.findById(req.params['id']);
    return organization ? { scopeType: 'ORGANIZATION', scopeId: organization.id } : null;
  };
}

function workspaceScopeFromParam(repositories: ReturnType<typeof createTenancyRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const workspace = await repositories.workspaces.findById(req.params['id']);
    return workspace ? { scopeType: 'WORKSPACE', scopeId: workspace.id } : null;
  };
}

function restaurantScopeFromParam(repositories: ReturnType<typeof createTenancyRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const restaurant = await repositories.restaurants.findById(req.params['id']);
    return restaurant ? { scopeType: 'RESTAURANT', scopeId: restaurant.id } : null;
  };
}

function outletScopeFromParam(repositories: ReturnType<typeof createTenancyRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const outlet = await repositories.outlets.findById(req.params['id']);
    return outlet ? { scopeType: 'OUTLET', scopeId: outlet.id } : null;
  };
}

function workspaceScopeFromQueryOrContext(req: Request): AuthorizationScopeRef | null {
  if (typeof req.query['organizationId'] === 'string') {
    return { scopeType: 'ORGANIZATION', scopeId: req.query['organizationId'] };
  }
  return organizationScope(req);
}

function restaurantScopeFromQueryOrContext(req: Request): AuthorizationScopeRef | null {
  if (typeof req.query['workspaceId'] === 'string') {
    return { scopeType: 'WORKSPACE', scopeId: req.query['workspaceId'] };
  }
  if (typeof req.query['organizationId'] === 'string') {
    return { scopeType: 'ORGANIZATION', scopeId: req.query['organizationId'] };
  }
  return organizationScope(req);
}

function outletScopeFromQueryOrContext(req: Request): AuthorizationScopeRef | null {
  if (typeof req.query['restaurantId'] === 'string') {
    return { scopeType: 'RESTAURANT', scopeId: req.query['restaurantId'] };
  }
  if (typeof req.query['workspaceId'] === 'string') {
    return { scopeType: 'WORKSPACE', scopeId: req.query['workspaceId'] };
  }
  if (typeof req.query['organizationId'] === 'string') {
    return { scopeType: 'ORGANIZATION', scopeId: req.query['organizationId'] };
  }
  return organizationScope(req);
}

function restaurantListCapability(req: Request): Capability {
  if (typeof req.query['workspaceId'] === 'string') {
    return { domain: 'restaurants', action: 'READ', scope: 'WORKSPACE' as const };
  }
  return { domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION' as const };
}

function outletListCapability(req: Request): Capability {
  if (typeof req.query['restaurantId'] === 'string') {
    return { domain: 'outlets', action: 'READ', scope: 'RESTAURANT' as const };
  }
  if (typeof req.query['workspaceId'] === 'string') {
    return { domain: 'outlets', action: 'READ', scope: 'WORKSPACE' as const };
  }
  return { domain: 'outlets', action: 'READ', scope: 'ORGANIZATION' as const };
}

interface TenancyRouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
}

export function createTenancyRouter(dependencies: TenancyRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => {
      next(new AppError('DATABASE_ERROR', 'Tenancy module requires a configured database.', 503));
    };

    router.get('/organizations', unavailable);
    router.post('/organizations', unavailable);
    router.get('/organizations/:id', unavailable);
    router.patch('/organizations/:id', unavailable);

    router.get('/workspaces', unavailable);
    router.post('/workspaces', unavailable);
    router.get('/workspaces/:id', unavailable);
    router.patch('/workspaces/:id', unavailable);

    router.get('/restaurants', unavailable);
    router.post('/restaurants', unavailable);
    router.get('/restaurants/:id', unavailable);
    router.patch('/restaurants/:id', unavailable);

    router.get('/outlets', unavailable);
    router.post('/outlets', unavailable);
    router.get('/outlets/:id', unavailable);
    router.patch('/outlets/:id', unavailable);

    return router;
  }

  const controllers = createTenancyControllers(dependencies.databaseManager, dependencies.config);
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService(createTenancyAuthorizationDependencies());
  const repositories = createTenancyRepositories();

  router.use(authMiddleware);

  router.get('/organizations', validateRequest({ query: organizationListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'organizations', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: organizationScope }), controllers.listOrganizations);
  router.post('/organizations', validateRequest({ body: organizationCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'organizations', action: 'CREATE', scope: 'ORGANIZATION' }, resolveScope: organizationScope }), controllers.createOrganization);
  router.get('/organizations/:id', validateRequest({ params: organizationParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'organizations', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: organizationScopeFromParam(repositories) }), controllers.getOrganization);
  router.patch('/organizations/:id', validateRequest({ params: organizationParamsSchema, body: organizationUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'organizations', action: 'UPDATE', scope: 'ORGANIZATION' }, resolveScope: organizationScopeFromParam(repositories) }), controllers.updateOrganization);

  router.get('/workspaces', validateRequest({ query: workspaceListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'workspaces', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: workspaceScopeFromQueryOrContext }), controllers.listWorkspaces);
  router.post('/workspaces', validateRequest({ body: workspaceCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'workspaces', action: 'CREATE', scope: 'ORGANIZATION' }, resolveScope: (req) => req.body.organizationId ? { scopeType: 'ORGANIZATION', scopeId: req.body.organizationId } : organizationScope(req) }), controllers.createWorkspace);
  router.get('/workspaces/:id', validateRequest({ params: workspaceParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'workspaces', action: 'READ', scope: 'WORKSPACE' }, resolveScope: workspaceScopeFromParam(repositories) }), controllers.getWorkspace);
  router.patch('/workspaces/:id', validateRequest({ params: workspaceParamsSchema, body: workspaceUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'workspaces', action: 'UPDATE', scope: 'WORKSPACE' }, resolveScope: workspaceScopeFromParam(repositories) }), controllers.updateWorkspace);

  router.get('/restaurants', validateRequest({ query: restaurantListSchema }), createAuthorizationMiddleware(authorization, { capability: restaurantListCapability, resolveScope: restaurantScopeFromQueryOrContext }), controllers.listRestaurants);
  router.post('/restaurants', validateRequest({ body: restaurantCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'restaurants', action: 'CREATE', scope: 'WORKSPACE' }, resolveScope: (req) => typeof req.body.workspaceId === 'string' ? { scopeType: 'WORKSPACE', scopeId: req.body.workspaceId } : organizationScope(req) }), controllers.createRestaurant);
  router.get('/restaurants/:id', validateRequest({ params: restaurantParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'restaurants', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScopeFromParam(repositories) }), controllers.getRestaurant);
  router.patch('/restaurants/:id', validateRequest({ params: restaurantParamsSchema, body: restaurantUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'restaurants', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: restaurantScopeFromParam(repositories) }), controllers.updateRestaurant);

  router.get('/outlets', validateRequest({ query: outletListSchema }), createAuthorizationMiddleware(authorization, { capability: outletListCapability, resolveScope: outletScopeFromQueryOrContext }), controllers.listOutlets);
  router.post('/outlets', validateRequest({ body: outletCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'outlets', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: (req) => typeof req.body.restaurantId === 'string' ? { scopeType: 'RESTAURANT', scopeId: req.body.restaurantId } : organizationScope(req) }), controllers.createOutlet);
  router.get('/outlets/:id', validateRequest({ params: outletParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'outlets', action: 'READ', scope: 'OUTLET' }, resolveScope: outletScopeFromParam(repositories) }), controllers.getOutlet);
  router.patch('/outlets/:id', validateRequest({ params: outletParamsSchema, body: outletUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'outlets', action: 'UPDATE', scope: 'OUTLET' }, resolveScope: outletScopeFromParam(repositories) }), controllers.updateOutlet);

  return router;
}
