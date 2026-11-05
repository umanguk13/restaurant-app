import { NextFunction, Request, Response, Router } from 'express';
import { Joi } from '../../../shared/validation/validation';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import { SequelizeUserRoleAssignmentRepository, SequelizeRolePermissionRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createKitchenControllers } from './controllers';
import { kitchenCreateSchema, kitchenListSchema, kitchenParamsSchema, kitchenStationCreateSchema, kitchenStationListSchema, kitchenStationParamsSchema, kitchenStationUpdateSchema, kitchenUpdateSchema, kotCreateSchema, kotItemParamsSchema, kotItemTransitionSchema, kotListSchema, kotParamsSchema, kotTransitionSchema, kotUpdateSchema, kotVoidSchema } from './validators';
import { SequelizeKitchenRepository, SequelizeKitchenStationRepository, SequelizeKotItemRepository, SequelizeKotRepository } from '../infrastructure/repositories';

function createAuthorizationDependencies() {
  return { users: new SequelizeAuthUserRepository(), assignments: new SequelizeUserRoleAssignmentRepository(), rolePermissions: new SequelizeRolePermissionRepository(), organizations: new SequelizeOrganizationRepository(), workspaces: new SequelizeWorkspaceRepository(), restaurants: new SequelizeRestaurantRepository(), outlets: new SequelizeOutletRepository() };
}

function restaurantScope(req: Request): AuthorizationScopeRef | null {
  return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null;
}

function outletScope(req: Request): AuthorizationScopeRef | null {
  return req.context?.outletId ? { scopeType: 'OUTLET', scopeId: req.context.outletId } : null;
}

function createKitchenScopeResolver() {
  const repository = new SequelizeKitchenRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const kitchen = await repository.findById(req.params['id']);
    return kitchen ? { scopeType: 'OUTLET', scopeId: kitchen.outletId } : null;
  };
}

function createStationScopeResolver() {
  const kitchenRepository = new SequelizeKitchenRepository();
  const stationRepository = new SequelizeKitchenStationRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const station = await stationRepository.findById(req.params['id']);
    if (!station) return null;
    const kitchen = await kitchenRepository.findById(station.kitchenId);
    return kitchen ? { scopeType: 'OUTLET', scopeId: kitchen.outletId } : null;
  };
}

export function createKitchenByKitchenIdScopeResolver() {
  const repository = new SequelizeKitchenRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const kitchenId = req.params['kitchenId'];
    if (typeof kitchenId !== 'string' || !kitchenId) return null;
    const kitchen = await repository.findById(kitchenId);
    return kitchen ? { scopeType: 'OUTLET', scopeId: kitchen.outletId } : null;
  };
}

export function createKotByKotIdScopeResolver() {
  const repository = new SequelizeKotRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const kotId = req.params['kotId'];
    if (typeof kotId !== 'string' || !kotId) return null;
    const kot = await repository.findById(kotId);
    return kot ? { scopeType: 'OUTLET', scopeId: kot.outletId } : null;
  };
}

function createKotScopeResolver() {
  const repository = new SequelizeKotRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const kot = await repository.findById(req.params['id']);
    return kot ? { scopeType: 'OUTLET', scopeId: kot.outletId } : null;
  };
}

function createKotItemScopeResolver() {
  const repository = new SequelizeKotRepository();
  const itemRepository = new SequelizeKotItemRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const item = await itemRepository.findById(req.params['id']);
    if (!item) return null;
    const kot = await repository.findById(item.kotId);
    return kot ? { scopeType: 'OUTLET', scopeId: kot.outletId } : null;
  };
}

function createKitchenCreateScopeResolver() {
  const outlets = new SequelizeOutletRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const outlet = await outlets.findById(req.body.outletId);
    return outlet ? { scopeType: 'OUTLET', scopeId: outlet.id } : null;
  };
}

function createKotCreateScopeResolver() {
  const kitchens = new SequelizeKitchenRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const kitchen = await kitchens.findById(req.body.kitchenId);
    return kitchen ? { scopeType: 'OUTLET', scopeId: kitchen.outletId } : null;
  };
}

interface KitchenRouteDependencies { config: AppConfig; databaseManager: DatabaseManager; }

export function createKitchenRouter(dependencies: KitchenRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => next(new AppError('DATABASE_ERROR', 'Kitchen module requires a configured database.', 503));
    router.get('/kitchens', unavailable); router.get('/kitchens/:id', unavailable); router.post('/kitchens', unavailable); router.patch('/kitchens/:id', unavailable);
    router.get('/kitchens/:kitchenId/stations', unavailable); router.post('/kitchens/:kitchenId/stations', unavailable); router.get('/kitchen-stations/:id', unavailable); router.patch('/kitchen-stations/:id', unavailable);
    router.get('/kots', unavailable); router.get('/kots/:id', unavailable); router.post('/kots', unavailable); router.patch('/kots/:id', unavailable); router.post('/kots/:id/transition', unavailable); router.post('/kots/:id/reprint', unavailable); router.post('/kots/:id/void', unavailable); router.get('/kots/:id/status-history', unavailable); router.get('/kots/:kotId/items', unavailable); router.get('/kot-items/:id', unavailable); router.post('/kot-items/:id/transition', unavailable); router.get('/kot-items/:id/status-history', unavailable);
    return router;
  }

  const controllers = createKitchenControllers(dependencies.databaseManager, dependencies.config);
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService(createAuthorizationDependencies());

  router.use(authMiddleware);

  router.get('/kitchens', validateRequest({ query: kitchenListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kitchen', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.listKitchens);
  router.get('/kitchens/:id', validateRequest({ params: kitchenParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kitchen', action: 'READ', scope: 'OUTLET' }, resolveScope: createKitchenScopeResolver() }), controllers.getKitchen);
  router.post('/kitchens', validateRequest({ body: kitchenCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kitchen', action: 'CREATE', scope: 'OUTLET' }, resolveScope: createKitchenCreateScopeResolver() }), controllers.createKitchen);
  router.patch('/kitchens/:id', validateRequest({ params: kitchenParamsSchema, body: kitchenUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kitchen', action: 'UPDATE', scope: 'OUTLET' }, resolveScope: createKitchenScopeResolver() }), controllers.updateKitchen);

  router.get('/kitchens/:kitchenId/stations', validateRequest({ params: Joi.object({ kitchenId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required() }).unknown(false), query: kitchenStationListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kitchen-stations', action: 'READ', scope: 'OUTLET' }, resolveScope: createKitchenByKitchenIdScopeResolver() }), controllers.listStations);
  router.post('/kitchens/:kitchenId/stations', validateRequest({ params: Joi.object({ kitchenId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required() }).unknown(false), body: kitchenStationCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kitchen-stations', action: 'CREATE', scope: 'OUTLET' }, resolveScope: createKitchenByKitchenIdScopeResolver() }), controllers.createStation);
  router.get('/kitchen-stations/:id', validateRequest({ params: kitchenStationParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kitchen-stations', action: 'READ', scope: 'OUTLET' }, resolveScope: createStationScopeResolver() }), controllers.getStation);
  router.patch('/kitchen-stations/:id', validateRequest({ params: kitchenStationParamsSchema, body: kitchenStationUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kitchen-stations', action: 'UPDATE', scope: 'OUTLET' }, resolveScope: createStationScopeResolver() }), controllers.updateStation);

  router.get('/kots', validateRequest({ query: kotListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'READ', scope: 'OUTLET' }, resolveScope: outletScope }), controllers.listKots);
  router.get('/kots/:id', validateRequest({ params: kotParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'READ', scope: 'OUTLET' }, resolveScope: createKotScopeResolver() }), controllers.getKot);
  router.post('/kots', validateRequest({ body: kotCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'CREATE', scope: 'OUTLET' }, resolveScope: createKotCreateScopeResolver() }), controllers.createKot);
  router.patch('/kots/:id', validateRequest({ params: kotParamsSchema, body: kotUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'UPDATE', scope: 'OUTLET' }, resolveScope: createKotScopeResolver() }), controllers.updateKot);
  router.post('/kots/:id/transition', validateRequest({ params: kotParamsSchema, body: kotTransitionSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'TRANSITION', scope: 'OUTLET' }, resolveScope: createKotScopeResolver() }), controllers.transitionKot);
  router.post('/kots/:id/reprint', validateRequest({ params: kotParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'REPRINT', scope: 'OUTLET' }, resolveScope: createKotScopeResolver() }), controllers.reprintKot);
  router.post('/kots/:id/void', validateRequest({ params: kotParamsSchema, body: kotVoidSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'VOID', scope: 'OUTLET' }, resolveScope: createKotScopeResolver() }), controllers.voidKot);
  router.get('/kots/:id/status-history', validateRequest({ params: kotParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'READ', scope: 'OUTLET' }, resolveScope: createKotScopeResolver() }), controllers.getKotStatusHistory);
  router.get('/kots/:kotId/items', validateRequest({ params: Joi.object({ kotId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required() }).unknown(false) }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot', action: 'READ', scope: 'OUTLET' }, resolveScope: createKotByKotIdScopeResolver() }), controllers.getKotItems);
  router.get('/kot-items/:id', validateRequest({ params: kotItemParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot-items', action: 'READ', scope: 'OUTLET' }, resolveScope: createKotItemScopeResolver() }), controllers.getKotItem);
  router.post('/kot-items/:id/transition', validateRequest({ params: kotItemParamsSchema, body: kotItemTransitionSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot-items', action: 'TRANSITION', scope: 'OUTLET' }, resolveScope: createKotItemScopeResolver() }), controllers.transitionKotItem);
  router.get('/kot-items/:id/status-history', validateRequest({ params: kotItemParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'kot-items', action: 'READ', scope: 'OUTLET' }, resolveScope: createKotItemScopeResolver() }), controllers.getKotItemStatusHistory);

  return router;
}
