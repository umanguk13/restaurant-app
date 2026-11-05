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
import { createPaymentControllers } from './controllers';
import { paymentCaptureSchema, paymentCancelSchema, paymentCreateSchema, paymentListSchema, paymentParamsSchema, paymentTransitionSchema, paymentUpdateSchema, refundCancelSchema, refundCreateSchema, refundListSchema, refundParamsSchema, refundProcessSchema } from './validators';
import { SequelizePaymentRepository, SequelizeRefundRepository } from '../infrastructure/repositories';

function createAuthorizationDependencies() { return { users: new SequelizeAuthUserRepository(), assignments: new SequelizeUserRoleAssignmentRepository(), rolePermissions: new SequelizeRolePermissionRepository(), organizations: new SequelizeOrganizationRepository(), workspaces: new SequelizeWorkspaceRepository(), restaurants: new SequelizeRestaurantRepository(), outlets: new SequelizeOutletRepository() }; }
function restaurantScope(req: Request): AuthorizationScopeRef | null { return req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null; }
function paymentCreateScopeResolver(req: Request): AuthorizationScopeRef | null { if (typeof req.body.outletId === 'string' && req.body.outletId) return { scopeType: 'OUTLET', scopeId: req.body.outletId }; if (typeof req.body.restaurantId === 'string' && req.body.restaurantId) return { scopeType: 'RESTAURANT', scopeId: req.body.restaurantId }; return restaurantScope(req); }
function ensureCurrentResourceScope(req: Request, resource: { restaurantId: string; outletId: string }): void {
  if ((req.context?.restaurantId && req.context.restaurantId !== resource.restaurantId) ||
      (req.context?.outletId && req.context.outletId !== resource.outletId)) {
    throw new AppError('FORBIDDEN', 'The requested payment data is outside the selected tenant context.', 403);
  }
}
function createPaymentScopeResolver() { const repository = new SequelizePaymentRepository(); return async (req: Request): Promise<AuthorizationScopeRef | null> => { const payment = await repository.findById(req.params['id']); if (!payment) return null; ensureCurrentResourceScope(req, payment); return { scopeType: 'OUTLET', scopeId: payment.outletId }; }; }
function refundScopeResolver() { const repository = new SequelizeRefundRepository(); return async (req: Request): Promise<AuthorizationScopeRef | null> => { const refund = await repository.findById(req.params['id']); if (!refund) return null; ensureCurrentResourceScope(req, refund); return { scopeType: 'OUTLET', scopeId: refund.outletId }; }; }

interface PaymentsRouteDependencies { config: AppConfig; databaseManager: DatabaseManager; }

function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<void> | void) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function createPaymentsRouter(dependencies: PaymentsRouteDependencies): Router {
  const router = Router(); const sequelize = dependencies.databaseManager.connect(); if (!sequelize) { const unavailable = (_req: Request, _res: Response, next: NextFunction): void => next(new AppError('DATABASE_ERROR', 'Payments module requires a configured database.', 503)); router.get('/payments', unavailable); router.get('/payments/:id', unavailable); router.post('/payments', unavailable); router.patch('/payments/:id', unavailable); router.post('/payments/:id/transition', unavailable); router.post('/payments/:id/capture', unavailable); router.post('/payments/:id/cancel', unavailable); router.get('/payments/:id/status-history', unavailable); router.get('/payments/refunds', unavailable); router.get('/payments/refunds/:id', unavailable); router.post('/payments/refunds', unavailable); router.post('/payments/refunds/:id/process', unavailable); router.post('/payments/refunds/:id/cancel', unavailable); return router; }
  const controllers = createPaymentControllers(dependencies.databaseManager, dependencies.config); const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager); const authorization = createAuthorizationService(createAuthorizationDependencies()); const paymentScopeResolver = createPaymentScopeResolver(); const refundResolver = refundScopeResolver();
  router.use(authMiddleware);
  router.get('/payments', validateRequest({ query: paymentListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'payments', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.listPayments));
  router.get('/payments/refunds', validateRequest({ query: refundListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'refunds', action: 'READ', scope: 'RESTAURANT' }, resolveScope: restaurantScope }), asyncRoute(controllers.listRefunds));
  router.get('/payments/:id', validateRequest({ params: paymentParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'payments', action: 'READ', scope: 'RESTAURANT' }, resolveScope: paymentScopeResolver }), asyncRoute(controllers.getPayment));
  router.post('/payments', validateRequest({ body: paymentCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'payments', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: paymentCreateScopeResolver }), asyncRoute(controllers.createPayment));
  router.patch('/payments/:id', validateRequest({ params: paymentParamsSchema, body: paymentUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'payments', action: 'UPDATE', scope: 'RESTAURANT' }, resolveScope: paymentScopeResolver }), asyncRoute(controllers.updatePayment));
  router.post('/payments/:id/transition', validateRequest({ params: paymentParamsSchema, body: paymentTransitionSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'payments', action: 'TRANSITION', scope: 'RESTAURANT' }, resolveScope: paymentScopeResolver }), asyncRoute(controllers.transitionPayment));
  router.post('/payments/:id/capture', validateRequest({ params: paymentParamsSchema, body: paymentCaptureSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'payments', action: 'CAPTURE', scope: 'RESTAURANT' }, resolveScope: paymentScopeResolver }), asyncRoute(controllers.capturePayment));
  router.post('/payments/:id/cancel', validateRequest({ params: paymentParamsSchema, body: paymentCancelSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'payments', action: 'CANCEL', scope: 'RESTAURANT' }, resolveScope: paymentScopeResolver }), asyncRoute(controllers.cancelPayment));
  router.get('/payments/:id/status-history', validateRequest({ params: paymentParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'payments', action: 'READ', scope: 'RESTAURANT' }, resolveScope: paymentScopeResolver }), asyncRoute(controllers.getPaymentHistory));
  router.get('/payments/refunds/:id', validateRequest({ params: refundParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'refunds', action: 'READ', scope: 'RESTAURANT' }, resolveScope: refundResolver }), asyncRoute(controllers.getRefund));
  router.post('/payments/refunds', validateRequest({ body: refundCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'refunds', action: 'CREATE', scope: 'RESTAURANT' }, resolveScope: paymentCreateScopeResolver }), asyncRoute(controllers.createRefund));
  router.post('/payments/refunds/:id/process', validateRequest({ params: refundParamsSchema, body: refundProcessSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'refunds', action: 'PROCESS', scope: 'RESTAURANT' }, resolveScope: refundResolver }), asyncRoute(controllers.processRefund));
  router.post('/payments/refunds/:id/cancel', validateRequest({ params: refundParamsSchema, body: refundCancelSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'refunds', action: 'CANCEL', scope: 'RESTAURANT' }, resolveScope: refundResolver }), asyncRoute(controllers.cancelRefund));
  return router;
}