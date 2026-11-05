import { NextFunction, Request, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { Joi } from '../../../shared/validation/validation';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { createProcurementControllers } from './controllers';
import { goodsReceiptCancelSchema, goodsReceiptCreateSchema, goodsReceiptListSchema, goodsReceiptParamsSchema, goodsReceiptPostSchema, purchaseOrderApproveSchema, purchaseOrderCancelSchema, purchaseOrderCreateSchema, purchaseOrderListSchema, purchaseOrderParamsSchema, purchaseOrderRejectSchema, purchaseOrderSubmitSchema, purchaseOrderUpdateSchema, supplierCreateSchema, supplierListSchema, supplierParamsSchema, supplierUpdateSchema } from './validators';
import { SequelizeGoodsReceiptRepository, SequelizeProcurementScopeLookupRepository, SequelizePurchaseOrderRepository, SequelizeSupplierRepository } from '../infrastructure/repositories';

function createAuthorizationDependencies() { return { users: new SequelizeAuthUserRepository(), assignments: new SequelizeUserRoleAssignmentRepository(), rolePermissions: new SequelizeRolePermissionRepository(), organizations: new SequelizeOrganizationRepository(), workspaces: new SequelizeWorkspaceRepository(), restaurants: new SequelizeRestaurantRepository(), outlets: new SequelizeOutletRepository() }; }
function restaurantScope(req: Request): AuthorizationScopeRef | null { return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null; }
function outletScope(req: Request): AuthorizationScopeRef | null { return req.context?.outletId ? { scopeType: 'OUTLET', scopeId: req.context.outletId } : null; }
function createSupplierScopeResolver() { const repository = new SequelizeSupplierRepository(); return async (req: Request): Promise<AuthorizationScopeRef | null> => { const supplier = await repository.findById(req.params['id']); return supplier ? { scopeType: 'RESTAURANT', scopeId: supplier.restaurantId } : null; }; }
function createPurchaseOrderScopeResolver() { const repository = new SequelizePurchaseOrderRepository(); return async (req: Request): Promise<AuthorizationScopeRef | null> => { const purchaseOrder = await repository.findById(req.params['id']); return purchaseOrder ? { scopeType: 'OUTLET', scopeId: purchaseOrder.outletId } : null; }; }
function createReceiptScopeResolver() { const repository = new SequelizeGoodsReceiptRepository(); return async (req: Request): Promise<AuthorizationScopeRef | null> => { const receipt = await repository.findById(req.params['id']); return receipt ? { scopeType: 'OUTLET', scopeId: receipt.outletId } : null; }; }
function createSupplierHistoryScopeResolver() { const repository = new SequelizeSupplierRepository(); return async (req: Request): Promise<AuthorizationScopeRef | null> => { const supplier = await repository.findById(req.params['supplierId']); return supplier ? { scopeType: 'RESTAURANT', scopeId: supplier.restaurantId } : null; }; }
function createSupplierCreateScopeResolver(req: Request): AuthorizationScopeRef | null { return req.body['restaurantId'] ? { scopeType: 'RESTAURANT', scopeId: req.body['restaurantId'] } : restaurantScope(req); }
function createPurchaseOrderCreateScopeResolver(req: Request): AuthorizationScopeRef | null { return req.body['outletId'] ? { scopeType: 'OUTLET', scopeId: req.body['outletId'] } : restaurantScope(req); }
function createReceiptCreateScopeResolver(req: Request): AuthorizationScopeRef | null { return req.body['outletId'] ? { scopeType: 'OUTLET', scopeId: req.body['outletId'] } : restaurantScope(req); }

interface ProcurementRouteDependencies { config: AppConfig; databaseManager: DatabaseManager; }

export function createProcurementRouter(dependencies: ProcurementRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();
  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => next(new AppError('DATABASE_ERROR', 'Procurement module requires a configured database.', 503));
    router.get('/procurement/suppliers', unavailable); router.get('/procurement/suppliers/:id', unavailable); router.post('/procurement/suppliers', unavailable); router.patch('/procurement/suppliers/:id', unavailable); router.get('/procurement/suppliers/:supplierId/purchase-orders', unavailable); router.get('/procurement/purchase-orders', unavailable); router.get('/procurement/purchase-orders/:id', unavailable); router.post('/procurement/purchase-orders', unavailable); router.patch('/procurement/purchase-orders/:id', unavailable); router.post('/procurement/purchase-orders/:id/submit', unavailable); router.post('/procurement/purchase-orders/:id/approve', unavailable); router.post('/procurement/purchase-orders/:id/reject', unavailable); router.post('/procurement/purchase-orders/:id/cancel', unavailable); router.get('/procurement/goods-receipts', unavailable); router.get('/procurement/goods-receipts/:id', unavailable); router.post('/procurement/goods-receipts', unavailable); router.post('/procurement/goods-receipts/:id/post', unavailable); router.post('/procurement/goods-receipts/:id/cancel', unavailable); return router;
  }

  const controllers = createProcurementControllers(dependencies.databaseManager, dependencies.config);
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService(createAuthorizationDependencies());
  router.use(authMiddleware);

  router.get('/procurement/suppliers', validateRequest({ query: supplierListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-suppliers', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), controllers.listSuppliers);
  router.post('/procurement/suppliers', validateRequest({ body: supplierCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-suppliers', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: createSupplierCreateScopeResolver }), controllers.createSupplier);
  router.get('/procurement/suppliers/:id', validateRequest({ params: supplierParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-suppliers', action: 'READ', scope: 'RESTAURANT' }, resolveScope: createSupplierScopeResolver() }), controllers.getSupplier);
  router.patch('/procurement/suppliers/:id', validateRequest({ params: supplierParamsSchema, body: supplierUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-suppliers', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: createSupplierScopeResolver() }), controllers.updateSupplier);
  router.get('/procurement/suppliers/:supplierId/purchase-orders', validateRequest({ params: Joi.object({ supplierId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required() }).unknown(false), query: purchaseOrderListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'READ', scope: 'RESTAURANT' }, resolveScope: createSupplierHistoryScopeResolver() }), controllers.listSupplierPurchaseHistory);

  router.get('/procurement/purchase-orders', validateRequest({ query: purchaseOrderListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'READ', scope: 'OUTLET' }, resolveScope: outletScope }), controllers.listPurchaseOrders);
  router.post('/procurement/purchase-orders', validateRequest({ body: purchaseOrderCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'CREATE', scope: 'OUTLET' }, resolveScope: createPurchaseOrderCreateScopeResolver }), controllers.createPurchaseOrder);
  router.get('/procurement/purchase-orders/:id', validateRequest({ params: purchaseOrderParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'READ', scope: 'OUTLET' }, resolveScope: createPurchaseOrderScopeResolver() }), controllers.getPurchaseOrder);
  router.patch('/procurement/purchase-orders/:id', validateRequest({ params: purchaseOrderParamsSchema, body: purchaseOrderUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'UPDATE', scope: 'OUTLET' }, resolveScope: createPurchaseOrderScopeResolver() }), controllers.updatePurchaseOrder);
  router.post('/procurement/purchase-orders/:id/submit', validateRequest({ params: purchaseOrderParamsSchema, body: purchaseOrderSubmitSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'SUBMIT', scope: 'OUTLET' }, resolveScope: createPurchaseOrderScopeResolver() }), controllers.submitPurchaseOrder);
  router.post('/procurement/purchase-orders/:id/approve', validateRequest({ params: purchaseOrderParamsSchema, body: purchaseOrderApproveSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'APPROVE', scope: 'RESTAURANT' }, resolveScope: createPurchaseOrderScopeResolver() }), controllers.approvePurchaseOrder);
  router.post('/procurement/purchase-orders/:id/reject', validateRequest({ params: purchaseOrderParamsSchema, body: purchaseOrderRejectSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'REJECT', scope: 'RESTAURANT' }, resolveScope: createPurchaseOrderScopeResolver() }), controllers.rejectPurchaseOrder);
  router.post('/procurement/purchase-orders/:id/cancel', validateRequest({ params: purchaseOrderParamsSchema, body: purchaseOrderCancelSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-purchase-orders', action: 'CANCEL', scope: 'RESTAURANT' }, resolveScope: createPurchaseOrderScopeResolver() }), controllers.cancelPurchaseOrder);

  router.get('/procurement/goods-receipts', validateRequest({ query: goodsReceiptListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-goods-receipts', action: 'READ', scope: 'OUTLET' }, resolveScope: outletScope }), controllers.listGoodsReceipts);
  router.post('/procurement/goods-receipts', validateRequest({ body: goodsReceiptCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-goods-receipts', action: 'CREATE', scope: 'OUTLET' }, resolveScope: createReceiptCreateScopeResolver }), controllers.createGoodsReceipt);
  router.get('/procurement/goods-receipts/:id', validateRequest({ params: goodsReceiptParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-goods-receipts', action: 'READ', scope: 'OUTLET' }, resolveScope: createReceiptScopeResolver() }), controllers.getGoodsReceipt);
  router.post('/procurement/goods-receipts/:id/post', validateRequest({ params: goodsReceiptParamsSchema, body: goodsReceiptPostSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-goods-receipts', action: 'POST', scope: 'OUTLET' }, resolveScope: createReceiptScopeResolver() }), controllers.postGoodsReceipt);
  router.post('/procurement/goods-receipts/:id/cancel', validateRequest({ params: goodsReceiptParamsSchema, body: goodsReceiptCancelSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'procurement-goods-receipts', action: 'CANCEL', scope: 'OUTLET' }, resolveScope: createReceiptScopeResolver() }), controllers.cancelGoodsReceipt);

  return router;
}