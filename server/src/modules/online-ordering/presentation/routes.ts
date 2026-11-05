import { NextFunction, Request, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createOnlineOrderingControllers } from './controllers';
import { channelCreateSchema, channelListSchema, channelParamsSchema, channelUpdateSchema, publicOrderCreateSchema, publicOrderingContextParamsSchema, publicSessionCreateSchema, sessionCreateSchema, sessionListSchema, sessionParamsSchema, sessionTokenParamsSchema, tableCreateSchema, tableListSchema, tableParamsSchema, tableUpdateSchema } from './validators';
import { SequelizeOnlineOrderingChannelRepository, SequelizeOrderingSessionRepository, SequelizeOrderingTableRepository } from '../infrastructure/repositories';

function createAuthorizationDependencies() {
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

function restaurantScope(req: Request): AuthorizationScopeRef | null {
  if (typeof req.body.restaurantId === 'string' && req.body.restaurantId) return { scopeType: 'RESTAURANT', scopeId: req.body.restaurantId };
  if (typeof req.query['restaurantId'] === 'string' && req.query['restaurantId']) return { scopeType: 'RESTAURANT', scopeId: req.query['restaurantId'] };
  return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null;
}

function channelScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const channel = await repositories.channels.findById(req.params['id']);
    return channel ? { scopeType: 'RESTAURANT', scopeId: channel.restaurantId } : null;
  };
}

function tableScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const table = await repositories.tables.findById(req.params['id']);
    return table ? { scopeType: 'RESTAURANT', scopeId: table.restaurantId } : null;
  };
}

function sessionScopeResolver(repositories: ReturnType<typeof createRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const session = await repositories.sessions.findById(req.params['id']);
    return session ? { scopeType: 'RESTAURANT', scopeId: session.restaurantId } : null;
  };
}

function createRepositories() {
  return {
    channels: new SequelizeOnlineOrderingChannelRepository(),
    tables: new SequelizeOrderingTableRepository(),
    sessions: new SequelizeOrderingSessionRepository(),
  };
}

interface OnlineOrderingRouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
}

function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void handler(req, res, next).catch(next);
  };
}

export function createOnlineOrderingRouter(dependencies: OnlineOrderingRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => next(new AppError('DATABASE_ERROR', 'Online ordering module requires a configured database.', 503));
    router.get('/online-ordering/channels', unavailable);
    router.post('/online-ordering/channels', unavailable);
    router.get('/online-ordering/channels/:id', unavailable);
    router.patch('/online-ordering/channels/:id', unavailable);
    router.get('/online-ordering/tables', unavailable);
    router.post('/online-ordering/tables', unavailable);
    router.get('/online-ordering/tables/:id', unavailable);
    router.patch('/online-ordering/tables/:id', unavailable);
    router.get('/online-ordering/sessions', unavailable);
    router.post('/online-ordering/sessions', unavailable);
    router.get('/online-ordering/sessions/:id', unavailable);
    router.post('/online-ordering/sessions/:id/close', unavailable);
    router.get('/public/ordering-sessions/:sessionToken', unavailable);
    router.get('/public/ordering-sessions/:sessionToken/menu', unavailable);
    router.post('/public/ordering-sessions', unavailable);
    router.post('/public/ordering-sessions/:sessionToken/orders', unavailable);
    return router;
  }

  const controllers = createOnlineOrderingControllers(dependencies.databaseManager, dependencies.config);
  const repositories = createRepositories();
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService(createAuthorizationDependencies());

  router.post('/public/ordering-sessions', validateRequest({ body: publicSessionCreateSchema }), asyncRoute(controllers.createPublicSession));
  router.get('/public/ordering-sessions/:sessionToken', validateRequest({ params: publicOrderingContextParamsSchema }), asyncRoute(controllers.getPublicSession));
  router.get('/public/ordering-sessions/:sessionToken/menu', validateRequest({ params: sessionTokenParamsSchema }), asyncRoute(controllers.getPublicMenu));
  router.post('/public/ordering-sessions/:sessionToken/orders', validateRequest({ params: sessionTokenParamsSchema, body: publicOrderCreateSchema }), asyncRoute(controllers.createPublicOrder));

  router.use('/online-ordering', authMiddleware);

  router.get('/online-ordering/channels', validateRequest({ query: channelListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.listChannels));
  router.post('/online-ordering/channels', validateRequest({ body: channelCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.createChannel));
  router.get('/online-ordering/channels/:id', validateRequest({ params: channelParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'READ', scope: 'RESTAURANT' }, resolveScope: channelScopeResolver(repositories) }), asyncRoute(controllers.getChannel));
  router.patch('/online-ordering/channels/:id', validateRequest({ params: channelParamsSchema, body: channelUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: channelScopeResolver(repositories) }), asyncRoute(controllers.updateChannel));

  router.get('/online-ordering/tables', validateRequest({ query: tableListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.listTables));
  router.post('/online-ordering/tables', validateRequest({ body: tableCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.createTable));
  router.get('/online-ordering/tables/:id', validateRequest({ params: tableParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'READ', scope: 'RESTAURANT' }, resolveScope: tableScopeResolver(repositories) }), asyncRoute(controllers.getTable));
  router.patch('/online-ordering/tables/:id', validateRequest({ params: tableParamsSchema, body: tableUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: tableScopeResolver(repositories) }), asyncRoute(controllers.updateTable));

  router.get('/online-ordering/sessions', validateRequest({ query: sessionListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.listSessions));
  router.post('/online-ordering/sessions', validateRequest({ body: sessionCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.createSession));
  router.get('/online-ordering/sessions/:id', validateRequest({ params: sessionParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'READ', scope: 'RESTAURANT' }, resolveScope: sessionScopeResolver(repositories) }), asyncRoute(controllers.getSession));
  router.post('/online-ordering/sessions/:id/close', validateRequest({ params: sessionParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'online-ordering', action: 'MANAGE', scope: 'RESTAURANT' }, resolveScope: sessionScopeResolver(repositories) }), asyncRoute(controllers.closeSession));

  return router;
}
