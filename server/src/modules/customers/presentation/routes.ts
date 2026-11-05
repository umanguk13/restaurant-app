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
import { createCustomerControllers } from './controllers';
import { addressCreateSchema, addressParamsSchema, addressUpdateSchema, customerCreateSchema, customerListSchema, customerOrderListSchema, customerParamsSchema, customerUpdateSchema } from './validators';
import { SequelizeCustomerAddressRepository, SequelizeCustomerRepository } from '../infrastructure/repositories';

interface CustomerRouteDependencies { config: AppConfig; databaseManager: DatabaseManager; }
function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<void>) { return (req: Request, res: Response, next: NextFunction): void => { void handler(req, res, next).catch(next); }; }
function createAuthorizationDependencies() { return { users: new SequelizeAuthUserRepository(), assignments: new SequelizeUserRoleAssignmentRepository(), rolePermissions: new SequelizeRolePermissionRepository(), organizations: new SequelizeOrganizationRepository(), workspaces: new SequelizeWorkspaceRepository(), restaurants: new SequelizeRestaurantRepository(), outlets: new SequelizeOutletRepository() }; }
function restaurantScope(req: Request): AuthorizationScopeRef | null { return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null; }
function customerScope(repositories: { customers: SequelizeCustomerRepository }) { return async (req: Request): Promise<AuthorizationScopeRef | null> => { const customer = await repositories.customers.findById(req.params['customerId']); return customer ? { scopeType: 'RESTAURANT', scopeId: customer.restaurantId } : null; }; }

export function createCustomerRouter(dependencies: CustomerRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();
  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => next(new AppError('DATABASE_ERROR', 'Customers module requires a configured database.', 503));
    router.get('/customers', unavailable); router.post('/customers', unavailable); router.get('/customers/:customerId', unavailable); router.patch('/customers/:customerId', unavailable); router.delete('/customers/:customerId', unavailable);
    router.get('/customers/:customerId/addresses', unavailable); router.post('/customers/:customerId/addresses', unavailable); router.get('/customers/:customerId/addresses/:addressId', unavailable); router.patch('/customers/:customerId/addresses/:addressId', unavailable); router.delete('/customers/:customerId/addresses/:addressId', unavailable); router.get('/customers/:customerId/orders', unavailable); return router;
  }
  const controllers = createCustomerControllers(dependencies.databaseManager, dependencies.config);
  const repositories = { customers: new SequelizeCustomerRepository(), addresses: new SequelizeCustomerAddressRepository() };
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService(createAuthorizationDependencies());
  router.use('/customers', authMiddleware);

  router.get('/customers', validateRequest({ query: customerListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customers', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.list));
  router.post('/customers', validateRequest({ body: customerCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customers', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.create));
  router.get('/customers/:customerId', validateRequest({ params: customerParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customers', action: 'READ', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.get));
  router.patch('/customers/:customerId', validateRequest({ params: customerParamsSchema, body: customerUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customers', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.update));
  router.delete('/customers/:customerId', validateRequest({ params: customerParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customers', action: 'DELETE', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.deactivate));

  router.get('/customers/:customerId/addresses', validateRequest({ params: customerParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customer-addresses', action: 'READ', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.listAddresses));
  router.post('/customers/:customerId/addresses', validateRequest({ params: customerParamsSchema, body: addressCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customer-addresses', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.createAddress));
  router.get('/customers/:customerId/addresses/:addressId', validateRequest({ params: addressParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customer-addresses', action: 'READ', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.getAddress));
  router.patch('/customers/:customerId/addresses/:addressId', validateRequest({ params: addressParamsSchema, body: addressUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customer-addresses', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.updateAddress));
  router.delete('/customers/:customerId/addresses/:addressId', validateRequest({ params: addressParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customer-addresses', action: 'DELETE', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.deleteAddress));
  router.get('/customers/:customerId/orders', validateRequest({ params: customerParamsSchema, query: customerOrderListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'customer-orders', action: 'READ', scope: 'RESTAURANT' }, resolveScope: customerScope(repositories) }), asyncRoute(controllers.listOrders));
  return router;
}
