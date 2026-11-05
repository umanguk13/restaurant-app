import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { createOrdersControllers } from './controllers';
import { orderCreateSchema, orderListSchema, orderParamsSchema, orderTransitionSchema, orderUpdateSchema } from './validators';
import { SequelizeOrderRepository } from '../infrastructure/repositories';
import { IntegrationEventPublisher } from '../../integration/application/dispatcher';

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
  return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null;
}

function selectedOrderScope(req: Request): AuthorizationScopeRef | null {
  if (req.context?.outletId) return { scopeType: 'OUTLET', scopeId: req.context.outletId };
  return restaurantScope(req);
}

function ordersCapability(action: 'READ' | 'CREATE' | 'UPDATE' | 'PLACE' | 'CONFIRM' | 'CANCEL' | 'STATUS') {
  return (req: Request) => ({
    domain: 'orders',
    action,
    scope: req.context?.outletId ? 'OUTLET' as const : 'RESTAURANT' as const,
  });
}

const requireSelectedRestaurantContext: RequestHandler = (req, _res, next) => {
  if (!req.context?.organizationId || !req.context.workspaceId || !req.context.restaurantId) {
    next(new AppError('VALIDATION_ERROR', 'Organization, workspace, and restaurant context are required for Orders.', 400));
    return;
  }
  next();
};

const requireSelectedOrderContext: RequestHandler = (req, _res, next) => {
  try {
    const context = req.context;
    if (!context?.organizationId || !context.workspaceId || !context.restaurantId) throw new AppError('VALIDATION_ERROR', 'Organization, workspace, and restaurant context are required for Orders.', 400);
    const input = req.body as Record<string, unknown>;
    const mismatched = input['organizationId'] !== context.organizationId ||
      input['workspaceId'] !== context.workspaceId ||
      input['restaurantId'] !== context.restaurantId ||
      (input['outletId'] ?? null) !== (context.outletId ?? null);
    if (mismatched) {
      throw new AppError('FORBIDDEN', 'Order context must match the selected authorized context.', 403);
    }
    next();
  } catch (error) {
    next(error);
  }
};

function createOrderScopeResolver() {
  const repository = new SequelizeOrderRepository();
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const order = await repository.findById(req.params['id']);
    if (!order) return null;
    const context = req.context;
    if (!context?.restaurantId) {
      throw new AppError('VALIDATION_ERROR', 'Restaurant context is required for Orders.', 400);
    }
    if (order.organizationId !== context.organizationId ||
        order.restaurantId !== context.restaurantId ||
        (context.workspaceId && order.workspaceId !== context.workspaceId) ||
        (context.outletId && order.outletId !== context.outletId)) {
      throw new AppError('NOT_FOUND', 'Order not found in the selected context.', 404);
    }
    return order.outletId ? { scopeType: 'OUTLET', scopeId: order.outletId } : { scopeType: 'RESTAURANT', scopeId: order.restaurantId };
  };
}

function orderCreateScopeResolver(req: Request): AuthorizationScopeRef | null {
  if (typeof req.body.outletId === 'string' && req.body.outletId) {
    return { scopeType: 'OUTLET', scopeId: req.body.outletId };
  }
  if (typeof req.body.restaurantId === 'string' && req.body.restaurantId) {
    return { scopeType: 'RESTAURANT', scopeId: req.body.restaurantId };
  }
  return restaurantScope(req);
}

interface OrdersRouteDependencies { config: AppConfig; databaseManager: DatabaseManager; integrationPublisher?: IntegrationEventPublisher; }

export function createOrdersRouter(dependencies: OrdersRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => next(new AppError('DATABASE_ERROR', 'Orders module requires a configured database.', 503));
    router.get('/orders', unavailable); router.get('/orders/:id', unavailable); router.post('/orders', unavailable); router.patch('/orders/:id', unavailable); router.post('/orders/:id/place', unavailable); router.post('/orders/:id/confirm', unavailable); router.post('/orders/:id/cancel', unavailable); router.post('/orders/:id/status', unavailable); router.get('/orders/:id/status-history', unavailable);
    return router;
  }

  const controllers = createOrdersControllers(dependencies.databaseManager, dependencies.config, dependencies.integrationPublisher);
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService(createAuthorizationDependencies());
  const orderScopeResolver = createOrderScopeResolver();

  router.use(authMiddleware, requireSelectedRestaurantContext);

  router.get('/orders', validateRequest({ query: orderListSchema }), createAuthorizationMiddleware(authorization, { capability: ordersCapability('READ'), resolveScope: selectedOrderScope }), controllers.listOrders);
  router.get('/orders/:id', validateRequest({ params: orderParamsSchema }), createAuthorizationMiddleware(authorization, { capability: ordersCapability('READ'), resolveScope: orderScopeResolver }), controllers.getOrder);
  router.post('/orders', validateRequest({ body: orderCreateSchema }), requireSelectedOrderContext, createAuthorizationMiddleware(authorization, { capability: ordersCapability('CREATE'), resolveScope: orderCreateScopeResolver }), controllers.createOrder);
  router.patch('/orders/:id', validateRequest({ params: orderParamsSchema, body: orderUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: ordersCapability('UPDATE'), resolveScope: orderScopeResolver }), controllers.updateOrder);
  router.post('/orders/:id/place', validateRequest({ params: orderParamsSchema }), createAuthorizationMiddleware(authorization, { capability: ordersCapability('PLACE'), resolveScope: orderScopeResolver }), controllers.placeOrder);
  router.post('/orders/:id/confirm', validateRequest({ params: orderParamsSchema }), createAuthorizationMiddleware(authorization, { capability: ordersCapability('CONFIRM'), resolveScope: orderScopeResolver }), controllers.confirmOrder);
  router.post('/orders/:id/cancel', validateRequest({ params: orderParamsSchema, body: orderTransitionSchema }), createAuthorizationMiddleware(authorization, { capability: ordersCapability('CANCEL'), resolveScope: orderScopeResolver }), controllers.cancelOrder);
  router.post('/orders/:id/status', validateRequest({ params: orderParamsSchema, body: orderTransitionSchema }), createAuthorizationMiddleware(authorization, { capability: ordersCapability('STATUS'), resolveScope: orderScopeResolver }), controllers.transitionOrderStatus);
  router.get('/orders/:id/status-history', validateRequest({ params: orderParamsSchema }), createAuthorizationMiddleware(authorization, { capability: ordersCapability('READ'), resolveScope: orderScopeResolver }), controllers.getStatusHistory);

  return router;
}
