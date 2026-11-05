import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { AppError } from '../../../shared/errors/app-error';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { SequelizeOutletRepository, SequelizeRestaurantRepository } from '../../tenancy/infrastructure/repositories';
import { SequelizeOutletSettingsRepository, SequelizeRestaurantSettingsRepository } from '../../restaurant-admin/infrastructure/repositories';
import { createOrdersUseCases } from '../application/use-cases';
import { SequelizeOrderCatalogRepository, SequelizeOrderDiscountRepository, SequelizeOrderIdempotencyRepository, SequelizeOrderItemModifierRepository, SequelizeOrderItemRepository, SequelizeOrderNumberCounterRepository, SequelizeOrderPaymentRepository, SequelizeOrderRepository, SequelizeOrderScopeLookupRepository, SequelizeOrderSettingsRepository, SequelizeOrderStatusHistoryRepository, SequelizeOrderTaxRepository } from '../infrastructure/repositories';
import { IntegrationEventPublisher } from '../../integration/application/dispatcher';
import { createCompletedOrderConsumption } from '../../inventory/application/consume-completed-order';
import { createOrderConsumptionReversal } from '../../inventory/application/reverse-order-consumption';
import { createOrderVoidPaymentIntegration } from '../../payments/application/order-void-integration';
import { PaymentModuleDependencies } from '../../payments/domain/repositories';
import { SequelizePaymentAllocationRepository, SequelizePaymentIdempotencyRepository, SequelizePaymentNumberCounterRepository, SequelizePaymentRepository, SequelizePaymentStatusHistoryRepository, SequelizeRefundNumberCounterRepository, SequelizeRefundRepository } from '../../payments/infrastructure/repositories';
import { AggregatorCreateOrderInput, AggregatorMapping, AggregatorOrderIngress } from '../../integration/domain/aggregators';
import { createAuthorizationService } from '../../authorization';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';

function toQueryNumber(value: unknown): number | undefined {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof value === 'number') return value;
  return undefined;
}

export function createOrdersControllers(databaseManager: DatabaseManager, _config: AppConfig, integrationPublisher?: IntegrationEventPublisher) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new AppError('DATABASE_ERROR', 'Orders module requires a configured database.', 503);
  const audit = createAuditService(new SequelizeAuditLogRepository());
  const paymentDependencies: PaymentModuleDependencies = {
    sequelize,
    orders: new SequelizeOrderRepository(),
    payments: new SequelizePaymentRepository(),
    paymentStatusHistory: new SequelizePaymentStatusHistoryRepository(),
    paymentAllocations: new SequelizePaymentAllocationRepository(),
    refunds: new SequelizeRefundRepository(),
    paymentCounters: new SequelizePaymentNumberCounterRepository(),
    refundCounters: new SequelizeRefundNumberCounterRepository(),
    idempotency: new SequelizePaymentIdempotencyRepository(),
    scopeLookup: {
      findRestaurantById: (id, transaction) => new SequelizeRestaurantRepository().findById(id, transaction),
      findOutletById: (id, transaction) => new SequelizeOutletRepository().findById(id, transaction),
    },
    settings: {
      findRestaurantSettings: (id, transaction) => new SequelizeRestaurantSettingsRepository().findByRestaurantId(id, transaction),
      findOutletSettings: (id, transaction) => new SequelizeOutletSettingsRepository().findByOutletId(id, transaction),
    },
    audit,
  };
  const authorization = createAuthorizationService({
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  });
  const orderVoidPayments = createOrderVoidPaymentIntegration(paymentDependencies, {
    authorizeRefundCreation: async (order, actorContext) => {
      if (!actorContext.authenticatedUserId || !actorContext.organizationId || !actorContext.sessionId || !order.outletId) {
        throw new AppError('UNAUTHORIZED', 'Authentication is required to prepare an order-void refund.', 401);
      }
      const result = await authorization.can({
        userId: actorContext.authenticatedUserId,
        organizationId: actorContext.organizationId,
        sessionId: actorContext.sessionId,
        status: 'ACTIVE',
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      }, {
        domain: 'refunds',
        action: 'CREATE',
        scope: 'OUTLET',
      }, {
        scopeType: 'OUTLET',
        scopeId: order.outletId,
      });
      if (!result.allowed) {
        throw new AppError('FORBIDDEN', 'Refund creation permission is required to void an order with a refundable captured payment.', 403);
      }
    },
  });
  const useCases = createOrdersUseCases({
    sequelize,
    orders: new SequelizeOrderRepository(),
    items: new SequelizeOrderItemRepository(),
    itemModifiers: new SequelizeOrderItemModifierRepository(),
    discounts: new SequelizeOrderDiscountRepository(),
    taxes: new SequelizeOrderTaxRepository(),
    payments: new SequelizeOrderPaymentRepository(),
    history: new SequelizeOrderStatusHistoryRepository(),
    counters: new SequelizeOrderNumberCounterRepository(),
    idempotency: new SequelizeOrderIdempotencyRepository(),
    catalog: new SequelizeOrderCatalogRepository(),
    scopeLookup: new SequelizeOrderScopeLookupRepository(),
    settings: new SequelizeOrderSettingsRepository(),
    audit,
    consumeCompletedOrder: createCompletedOrderConsumption(audit),
    reverseCompletedOrderConsumption: (orderId, actorContext, transaction) =>
      createOrderConsumptionReversal(audit)(orderId, actorContext, transaction, {
        expectedOrderStatus: 'COMPLETED',
        allowMissingConsumption: true,
      }),
    getOrderFinancialDisposition: orderVoidPayments.getDisposition,
    prepareCompletedOrderFinancialDisposition: orderVoidPayments.preparePendingRefunds,
    integrationPublisher,
  });

  async function actor(req: Request) {
    return {
      organizationId: req.context?.organizationId ?? null,
      workspaceId: req.context?.workspaceId ?? null,
      restaurantId: req.context?.restaurantId ?? null,
      outletId: req.context?.outletId ?? null,
      authenticatedUserId: req.context?.authenticatedUserId ?? null,
      sessionId: req.context?.sessionId ?? null,
      requestId: req.context?.requestId ?? req.requestId ?? null,
      correlationId: req.context?.correlationId ?? req.requestId ?? null,
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    };
  }

    return {
    listOrders: async (req: Request, res: Response, next: NextFunction) => { try { const requestedRestaurantId = typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : undefined; if (requestedRestaurantId && requestedRestaurantId !== req.context?.restaurantId) throw new AppError('FORBIDDEN', 'Orders can only be listed in the selected restaurant context.', 403); const requestedOutletId = typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined; if (req.context?.outletId && requestedOutletId && requestedOutletId !== req.context.outletId) throw new AppError('FORBIDDEN', 'Orders can only be listed in the selected outlet context.', 403); const data = await useCases.listOrders({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, restaurantId: req.context?.restaurantId, outletId: req.context?.outletId ?? requestedOutletId, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined, orderType: typeof req.query['orderType'] === 'string' ? req.query['orderType'] : undefined, source: typeof req.query['source'] === 'string' ? req.query['source'] : undefined, customerId: typeof req.query['customerId'] === 'string' ? req.query['customerId'] : undefined, fromDate: typeof req.query['fromDate'] === 'string' ? req.query['fromDate'] : undefined, toDate: typeof req.query['toDate'] === 'string' ? req.query['toDate'] : undefined, orderNumber: typeof req.query['orderNumber'] === 'string' ? req.query['orderNumber'] : undefined, search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getOrder: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getOrder(req.params['id']))); } catch (error) { next(error); } },
    createOrder: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createOrder({ ...req.body, idempotencyKey: req.header('Idempotency-Key') ?? req.header('idempotency-key') ?? null }, await actor(req)); res.status(201).json(createMutationResponse(created, 'Order created')); } catch (error) { next(error); } },
    createAggregatorOrder: async (input: AggregatorCreateOrderInput, mapping: AggregatorMapping) => {
      if (!mapping.enabled ||
          input.organizationId !== mapping.organizationId ||
          input.workspaceId !== mapping.workspaceId ||
          input.restaurantId !== mapping.restaurantId ||
          (input.outletId ?? null) !== mapping.outletId ||
          input.source !== 'IMPORT' ||
          !input.externalEventId) {
        throw new AppError('FORBIDDEN', 'Aggregator order context does not match its enabled integration mapping.', 403);
      }
      const { externalEventId, ...orderInput } = input;
      return useCases.createOrder(orderInput, {
        organizationId: mapping.organizationId,
        workspaceId: mapping.workspaceId,
        restaurantId: mapping.restaurantId,
        outletId: mapping.outletId,
        systemActor: {
          type: 'AGGREGATOR',
          integrationId: mapping.id,
          provider: mapping.provider,
          externalEventId,
        },
        requestId: `aggregator:${mapping.id}:${externalEventId}`,
        correlationId: `aggregator:${mapping.id}:${externalEventId}`,
      });
    },
    updateOrder: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateOrder(req.params['id'], req.body, await actor(req)); res.status(200).json(createMutationResponse(updated, 'Order updated')); } catch (error) { next(error); } },
    placeOrder: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.placeOrder(req.params['id'], await actor(req)); res.status(200).json(createMutationResponse(updated, 'Order placed')); } catch (error) { next(error); } },
    confirmOrder: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.confirmOrder(req.params['id'], await actor(req)); res.status(200).json(createMutationResponse(updated, 'Order confirmed')); } catch (error) { next(error); } },
    cancelOrder: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.cancelOrder(req.params['id'], typeof req.body.reason === 'string' ? req.body.reason : null, await actor(req)); res.status(200).json(createMutationResponse(updated, updated.status === 'VOIDED' ? 'Order voided' : 'Order cancelled')); } catch (error) { next(error); } },
    transitionOrderStatus: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.transitionOrderStatus({ orderId: req.params['id'], toStatus: req.body.toStatus, reason: typeof req.body.reason === 'string' ? req.body.reason : null, metadata: req.body.metadata ?? null }, await actor(req)); res.status(200).json(createMutationResponse(updated, 'Order status changed')); } catch (error) { next(error); } },
    getStatusHistory: async (req: Request, res: Response, next: NextFunction) => { try { const history = await useCases.getOrderStatusHistory(req.params['id']); res.status(200).json(createListResponse(history, { page: 1, pageSize: history.length || 1, total: history.length, totalPages: 1 })); } catch (error) { next(error); } },
  };
}

export function createAggregatorOrderIngress(
  databaseManager: DatabaseManager,
  config: AppConfig,
  integrationPublisher?: IntegrationEventPublisher,
): AggregatorOrderIngress {
  const controllers = createOrdersControllers(databaseManager, config, integrationPublisher);
  return {
    createOrder: async (input, mapping) => {
      const created = await controllers.createAggregatorOrder(input, mapping);
      if (!created) throw new AppError('DATABASE_ERROR', 'Orders returned no canonical result for aggregator ingress.', 503);
      return { id: created.id };
    },
  };
}
