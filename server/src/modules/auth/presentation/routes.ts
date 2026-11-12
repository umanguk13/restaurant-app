import { NextFunction, Request, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../infrastructure/security';
import { createAuthControllers } from './controllers';
import { capabilitiesQuerySchema, loginSchema, passwordChangeSchema, refreshSchema } from './validators';
import { RateLimitService } from '../../../infrastructure/redis/contracts';
import { createDistributedRateLimitMiddleware } from '../../../middleware/rate-limit.middleware';
import { createAuthorizationService } from '../../authorization';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { SequelizeAuthUserRepository } from '../infrastructure/repositories';

interface AuthRouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
  rateLimitService?: RateLimitService;
}

function disableConditionalCaching(req: Request, res: Response, next: NextFunction): void {
  delete req.headers['if-none-match'];
  delete req.headers['if-modified-since'];
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  next();
}

export function createAuthRouter(dependencies: AuthRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => {
      next(new AppError('DATABASE_ERROR', 'Authentication module requires a configured database.', 503));
    };

    router.post('/auth/login', unavailable);
    router.post('/auth/refresh', unavailable);
    router.post('/auth/logout', unavailable);
    router.get('/auth/me', unavailable);
    router.get('/auth/capabilities', unavailable);
    router.get('/auth/context-options', unavailable);
    router.patch('/auth/password', unavailable);
    return router;
  }

  const controllers = createAuthControllers(dependencies.databaseManager, dependencies.config);
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorizationRepositories = {
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
  const authorization = createAuthorizationService(authorizationRepositories);
  router.get('/auth/context-options', authMiddleware, disableConditionalCaching, async (req, res, next) => {
    try {
      if (!req.context?.authenticatedUserId || !req.context.organizationId || !req.context.sessionId) {
        throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
      }
      const identity = {
        userId: req.context.authenticatedUserId,
        organizationId: req.context.organizationId,
        sessionId: req.context.sessionId,
        status: 'ACTIVE' as const,
        issuedAt: new Date(),
        expiresAt: new Date(),
      };
      const assignedScopes = await authorization.assignedScopes(identity);
      const restaurantBoundScope = await authorization.restaurantBoundScope(identity);
      const organizations = new Map<string, NonNullable<Awaited<ReturnType<SequelizeOrganizationRepository['findById']>>>>();
      const workspaces = new Map<string, NonNullable<Awaited<ReturnType<SequelizeWorkspaceRepository['findById']>>>>();
      const restaurants = new Map<string, NonNullable<Awaited<ReturnType<SequelizeRestaurantRepository['findById']>>>>();
      const outlets = new Map<string, NonNullable<Awaited<ReturnType<SequelizeOutletRepository['findById']>>>>();
      const listAll = async <T>(loadPage: (page: number) => Promise<{ data: T[]; pagination: { totalPages: number } }>): Promise<T[]> => {
        const firstPage = await loadPage(1);
        const results = [...firstPage.data];
        for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
          results.push(...(await loadPage(page)).data);
        }
        return results;
      };
      const addOutlet = async (outletId: string): Promise<void> => {
        const outlet = await authorizationRepositories.outlets.findById(outletId);
        if (!outlet || outlet.status !== 'ACTIVE') return;
        const restaurant = await authorizationRepositories.restaurants.findById(outlet.restaurantId);
        if (!restaurant || restaurant.status !== 'ACTIVE') return;
        const workspace = await authorizationRepositories.workspaces.findById(restaurant.workspaceId);
        if (!workspace || workspace.status !== 'ACTIVE' || workspace.organizationId !== req.context!.organizationId) return;
        const organization = await authorizationRepositories.organizations.findById(workspace.organizationId);
        if (!organization || organization.status !== 'ACTIVE') return;
        organizations.set(organization.id, organization);
        workspaces.set(workspace.id, workspace);
        restaurants.set(restaurant.id, restaurant);
        outlets.set(outlet.id, outlet);
      };
      const addRestaurant = async (restaurantId: string): Promise<void> => {
        const restaurant = await authorizationRepositories.restaurants.findById(restaurantId);
        if (!restaurant || restaurant.status !== 'ACTIVE') return;
        const workspace = await authorizationRepositories.workspaces.findById(restaurant.workspaceId);
        if (!workspace || workspace.status !== 'ACTIVE' || workspace.organizationId !== req.context!.organizationId) return;
        const organization = await authorizationRepositories.organizations.findById(workspace.organizationId);
        if (!organization || organization.status !== 'ACTIVE') return;
        organizations.set(organization.id, organization);
        workspaces.set(workspace.id, workspace);
        restaurants.set(restaurant.id, restaurant);
        const childOutlets = await listAll((page) => authorizationRepositories.outlets.list({
          restaurantId: restaurant.id, status: 'ACTIVE', page, pageSize: 100,
        }));
        for (const outlet of childOutlets) {
          outlets.set(outlet.id, outlet);
        }
      };
      const addWorkspace = async (workspaceId: string): Promise<void> => {
        const workspace = await authorizationRepositories.workspaces.findById(workspaceId);
        if (!workspace || workspace.status !== 'ACTIVE' || workspace.organizationId !== req.context!.organizationId) return;
        const organization = await authorizationRepositories.organizations.findById(workspace.organizationId);
        if (!organization || organization.status !== 'ACTIVE') return;
        organizations.set(organization.id, organization);
        workspaces.set(workspace.id, workspace);
        const childRestaurants = await listAll((page) => authorizationRepositories.restaurants.list({
          workspaceId: workspace.id, status: 'ACTIVE', page, pageSize: 100,
        }));
        for (const restaurant of childRestaurants) await addRestaurant(restaurant.id);
      };
      const addOrganization = async (organizationId: string): Promise<void> => {
        if (organizationId !== req.context!.organizationId) return;
        const organization = await authorizationRepositories.organizations.findById(organizationId);
        if (!organization || organization.status !== 'ACTIVE') return;
        organizations.set(organization.id, organization);
        const childWorkspaces = await listAll((page) => authorizationRepositories.workspaces.list({
          organizationId: organization.id, status: 'ACTIVE', page, pageSize: 100,
        }));
        for (const workspace of childWorkspaces) await addWorkspace(workspace.id);
      };

      for (const scope of assignedScopes) {
        if (scope.scopeType === 'ORGANIZATION') {
          await addOrganization(scope.scopeId);
        } else if (scope.scopeType === 'WORKSPACE') {
          await addWorkspace(scope.scopeId);
        } else if (scope.scopeType === 'RESTAURANT') {
          await addRestaurant(scope.scopeId);
        } else {
          await addOutlet(scope.scopeId);
        }
      }

      res.status(200).json({
        data: {
          organizations: [...organizations.values()],
          workspaces: [...workspaces.values()],
          restaurants: [...restaurants.values()],
          outlets: [...outlets.values()],
          restaurantBoundRestaurantId: restaurantBoundScope &&
            restaurants.has(restaurantBoundScope.restaurantId)
            ? restaurantBoundScope.restaurantId
            : null,
        },
      });
    } catch (error) {
      next(error);
    }
  });
  const limits = dependencies.config.rateLimits;
  const rateLimit = (purpose: string, settings: { limit: number; windowMs: number }, identity: (req: Request) => string) => createDistributedRateLimitMiddleware({ enabled: limits?.enabled === true, service: dependencies.rateLimitService, purpose, ...settings, identifier: identity });

  router.post('/auth/login', validateRequest({ body: loginSchema }), controllers.login);
  router.post('/auth/refresh', validateRequest({ body: refreshSchema }), controllers.refresh);
  router.post('/auth/logout', authMiddleware, controllers.logout);
  router.get('/auth/me', authMiddleware, controllers.me);
  router.get('/auth/capabilities', authMiddleware, disableConditionalCaching, validateRequest({ query: capabilitiesQuerySchema }), async (req, res, next) => {
    try {
      if (!req.context?.authenticatedUserId || !req.context.organizationId || !req.context.sessionId) {
        throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
      }
      const capabilities = await authorization.capabilities({
        userId: req.context.authenticatedUserId,
        organizationId: req.context.organizationId,
        sessionId: req.context.sessionId,
        status: 'ACTIVE',
        issuedAt: new Date(),
        expiresAt: new Date(),
      }, {
        scopeType: req.query['scopeType'] as 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET',
        scopeId: req.query['scopeId'] as string,
      });
      res.status(200).json({
        data: {
          scopeType: req.query['scopeType'],
          scopeId: req.query['scopeId'],
          capabilities,
        },
      });
    } catch (error) {
      next(error);
    }
  });
  router.patch('/auth/password', authMiddleware, rateLimit('auth-password-change', limits?.passwordChange ?? { limit: 5, windowMs: 300000 }, (req) => req.context?.authenticatedUserId ?? req.ip ?? 'unknown'), validateRequest({ body: passwordChangeSchema }), controllers.changePassword);

  return router;
}
