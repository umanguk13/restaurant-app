import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppConfig } from '../../../config/app.config';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { SequelizeOrderRepository } from '../../orders/infrastructure/repositories';
import { SequelizeRestaurantRepository, SequelizeOutletRepository } from '../../tenancy/infrastructure/repositories';
import { SequelizeRestaurantSettingsRepository, SequelizeOutletSettingsRepository } from '../../restaurant-admin/infrastructure/repositories';
import { createPaymentUseCases } from '../application/use-cases';
import { PaymentModuleDependencies } from '../domain/repositories';
import { SequelizePaymentAllocationRepository, SequelizePaymentIdempotencyRepository, SequelizePaymentNumberCounterRepository, SequelizePaymentRepository, SequelizePaymentStatusHistoryRepository, SequelizeRefundRepository, SequelizeRefundNumberCounterRepository } from '../infrastructure/repositories';
import { AppError } from '../../../shared/errors/app-error';

export function createPaymentControllers(databaseManager: DatabaseManager, _config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new Error('Payments controllers require a configured database.');
  const idempotencyKey = (req: any): string | null => req.body.idempotencyKey ?? req.get('Idempotency-Key') ?? req.get('x-idempotency-key') ?? null;
  const dependencies: PaymentModuleDependencies = {
    sequelize,
    orders: new SequelizeOrderRepository(),
    payments: new SequelizePaymentRepository(),
    paymentStatusHistory: new SequelizePaymentStatusHistoryRepository(),
    paymentAllocations: new SequelizePaymentAllocationRepository(),
    refunds: new SequelizeRefundRepository(),
    paymentCounters: new SequelizePaymentNumberCounterRepository(),
    refundCounters: new SequelizeRefundNumberCounterRepository(),
    idempotency: new SequelizePaymentIdempotencyRepository(),
    scopeLookup: { findRestaurantById: (id) => new SequelizeRestaurantRepository().findById(id), findOutletById: (id) => new SequelizeOutletRepository().findById(id) },
    settings: { findRestaurantSettings: (id) => new SequelizeRestaurantSettingsRepository().findByRestaurantId(id), findOutletSettings: (id) => new SequelizeOutletSettingsRepository().findByOutletId(id) },
    audit: createAuditService(new SequelizeAuditLogRepository()),
  };
  const useCases = createPaymentUseCases(dependencies);
  const currentListScope = (req: any): { restaurantId: string; outletId?: string } => {
    const { restaurantId, outletId } = req.context ?? {};
    if (!restaurantId) throw new AppError('INVALID_AUTHORIZATION_SCOPE', 'A restaurant context is required.', 400);
    return { restaurantId, ...(outletId ? { outletId } : {}) };
  };
  return {
    listPayments: async (req: any, res: any) => res.json(await useCases.listPayments({
      ...req.query,
      ...currentListScope(req),
    })),
    getPayment: async (req: any, res: any) => res.json(await useCases.getPayment(req.params.id)),
    createPayment: async (req: any, res: any) => res.status(201).json(await useCases.createPayment({ ...req.body, idempotencyKey: idempotencyKey(req) }, req.context ?? {})),
    updatePayment: async (req: any, res: any) => res.json(await useCases.updatePayment(req.params.id, req.body, req.context ?? {})),
    transitionPayment: async (req: any, res: any) => res.json(await useCases.transitionPayment(req.params.id, { ...req.body, idempotencyKey: idempotencyKey(req) }, req.context ?? {})),
    capturePayment: async (req: any, res: any) => res.json(await useCases.capturePayment(req.params.id, { ...req.body, idempotencyKey: idempotencyKey(req) }, req.context ?? {})),
    cancelPayment: async (req: any, res: any) => res.json(await useCases.cancelPayment(req.params.id, { ...req.body, idempotencyKey: idempotencyKey(req) }, req.context ?? {})),
    getPaymentHistory: async (req: any, res: any) => res.json(await useCases.getPaymentHistory(req.params.id)),
    listRefunds: async (req: any, res: any) => res.json(await useCases.listRefunds({
      ...req.query,
      ...currentListScope(req),
    })),
    getRefund: async (req: any, res: any) => res.json(await useCases.getRefund(req.params.id)),
    createRefund: async (req: any, res: any) => res.status(201).json(await useCases.createRefund({ ...req.body, idempotencyKey: idempotencyKey(req) }, req.context ?? {})),
    processRefund: async (req: any, res: any) => res.json(await useCases.processRefund(req.params.id, { ...req.body, idempotencyKey: idempotencyKey(req) }, req.context ?? {})),
    cancelRefund: async (req: any, res: any) => res.json(await useCases.cancelRefund(req.params.id, { ...req.body, idempotencyKey: idempotencyKey(req) }, req.context ?? {})),
  };
}