import { NextFunction, Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { AppError } from '../../../shared/errors/app-error';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository } from '../../tenancy/infrastructure/repositories';
import { SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { SequelizeOutletSettingsRepository, SequelizeRestaurantSettingsRepository } from '../../restaurant-admin/infrastructure/repositories';
import { SequelizeSettingsRepository } from '../../settings/infrastructure/repositories';
import { SettingsScopeType } from '../../settings/domain/entities';
import { createOrdersUseCases } from '../../orders/application/use-cases';
import { SequelizeOrderCatalogRepository, SequelizeOrderDiscountRepository, SequelizeOrderIdempotencyRepository, SequelizeOrderItemModifierRepository, SequelizeOrderItemRepository, SequelizeOrderNumberCounterRepository, SequelizeOrderPaymentRepository, SequelizeOrderRepository, SequelizeOrderScopeLookupRepository, SequelizeOrderSettingsRepository, SequelizeOrderStatusHistoryRepository, SequelizeOrderTaxRepository } from '../../orders/infrastructure/repositories';
import { createOnlineOrderingUseCases } from '../application/use-cases';
import { createPublicMenuUseCase } from '../application/public-menu';
import { SequelizeMenuCategoryRepository, SequelizeMenuItemAvailabilityRepository, SequelizeMenuItemModifierGroupRepository, SequelizeMenuItemPriceRepository, SequelizeMenuItemRepository, SequelizeMenuRepository, SequelizeModifierGroupRepository, SequelizeModifierRepository } from '../../catalog/infrastructure/repositories';
import { SequelizeOnlineOrderingChannelRepository, SequelizeOrderingSessionRepository, SequelizeOrderingTableRepository } from '../infrastructure/repositories';
import { createCompletedOrderConsumption } from '../../inventory/application/consume-completed-order';
import { createOrderConsumptionReversal } from '../../inventory/application/reverse-order-consumption';

function toQueryNumber(value: unknown): number | undefined {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof value === 'number') return value;
  return undefined;
}

function idempotencyKey(req: Request): string | null {
  return req.header('Idempotency-Key') ?? req.header('idempotency-key') ?? null;
}

function sessionIdempotencyKey(sessionId: string, externalKey: string | null): string | null {
  return externalKey ? createHash('sha256').update(`${sessionId}:${externalKey}`, 'utf8').digest('hex') : null;
}

function createOrdersDependencies(databaseManager: DatabaseManager, _config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new AppError('DATABASE_ERROR', 'Online ordering module requires a configured database.', 503);
  const audit = createAuditService(new SequelizeAuditLogRepository());
  const reverseConsumption = createOrderConsumptionReversal(audit);
  return createOrdersUseCases({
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
    reverseCompletedOrderConsumption: (orderId, actor, transaction) => reverseConsumption(orderId, actor, transaction, {
      expectedOrderStatus: 'COMPLETED',
      allowMissingConsumption: true,
    }),
  });
}

export function createOnlineOrderingControllers(databaseManager: DatabaseManager, _config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new AppError('DATABASE_ERROR', 'Online ordering module requires a configured database.', 503);

  const useCases = createOnlineOrderingUseCases({
    channels: new SequelizeOnlineOrderingChannelRepository(),
    tables: new SequelizeOrderingTableRepository(),
    sessions: new SequelizeOrderingSessionRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
    restaurantSettings: new SequelizeRestaurantSettingsRepository(),
    outletSettings: new SequelizeOutletSettingsRepository(),
    settings: new SequelizeSettingsRepository(),
    resolveFeatureScopes: async (restaurantId, outletId) => {
      const restaurant = await new SequelizeRestaurantRepository().findById(restaurantId);
      if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found.', 404);
      const workspaces = new SequelizeWorkspaceRepository();
      const workspace = await workspaces.findById(restaurant.workspaceId);
      if (!workspace) throw new AppError('NOT_FOUND', 'Workspace not found.', 404);
      const organization = await new SequelizeOrganizationRepository().findById(workspace.organizationId);
      if (!organization) throw new AppError('NOT_FOUND', 'Organization not found.', 404);
      const scopes: Array<{ scopeType: SettingsScopeType; scopeId: string }> = [
        { scopeType: 'ORGANIZATION' as const, scopeId: organization.id },
        { scopeType: 'WORKSPACE' as const, scopeId: workspace.id },
        { scopeType: 'RESTAURANT' as const, scopeId: restaurant.id },
      ];
      if (outletId) {
        const outlet = await new SequelizeOutletRepository().findById(outletId);
        if (!outlet || outlet.restaurantId !== restaurant.id) {
          throw new AppError('INVALID_AUTHORIZATION_SCOPE', 'Outlet does not belong to the ordering channel restaurant.', 400);
        }
        scopes.push({ scopeType: 'OUTLET' as const, scopeId: outlet.id });
      }
      return scopes;
    },
  });
  const publicMenu = createPublicMenuUseCase({
    menus: new SequelizeMenuRepository(),
    categories: new SequelizeMenuCategoryRepository(),
    items: new SequelizeMenuItemRepository(),
    prices: new SequelizeMenuItemPriceRepository(),
    modifierGroups: new SequelizeModifierGroupRepository(),
    modifiers: new SequelizeModifierRepository(),
    itemModifierGroups: new SequelizeMenuItemModifierGroupRepository(),
    availability: new SequelizeMenuItemAvailabilityRepository(),
  });
  const orders = createOrdersDependencies(databaseManager, _config);

  async function resolveSessionForRequest(req: Request) {
    const context = await useCases.buildSessionContext(req.params['sessionToken']);
    return context;
  }

  async function actor(req: Request) {
    return {
      organizationId: req.context?.organizationId ?? null,
      workspaceId: req.context?.workspaceId ?? null,
      restaurantId: req.context?.restaurantId ?? null,
      outletId: req.context?.outletId ?? null,
      authenticatedUserId: req.context?.authenticatedUserId ?? null,
      sessionId: req.context?.sessionId ?? null,
      requestId: req.context?.requestId ?? req.requestId ?? null,
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    };
  }

  return {
    listChannels: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listChannels({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined, channelType: typeof req.query['channelType'] === 'string' ? req.query['channelType'] : undefined, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getChannel: async (req: Request, res: Response, next: NextFunction) => { try { const channel = await useCases.getChannel(req.params['id']); if (!channel) throw new AppError('NOT_FOUND', 'Channel not found.', 404); res.status(200).json(createSingleResponse(channel)); } catch (error) { next(error); } },
    createChannel: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createChannel(req.body); res.status(201).json(createMutationResponse(created, 'Channel created')); } catch (error) { next(error); } },
    updateChannel: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateChannel(req.params['id'], req.body); res.status(200).json(createMutationResponse(updated, 'Channel updated')); } catch (error) { next(error); } },
    listTables: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listTables({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getTable: async (req: Request, res: Response, next: NextFunction) => { try { const table = await useCases.getTable(req.params['id']); if (!table) throw new AppError('NOT_FOUND', 'Table not found.', 404); res.status(200).json(createSingleResponse(table)); } catch (error) { next(error); } },
    createTable: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createTable(req.body); res.status(201).json(createMutationResponse(created, 'Table created')); } catch (error) { next(error); } },
    updateTable: async (req: Request, res: Response, next: NextFunction) => { try { const updated = await useCases.updateTable(req.params['id'], req.body); res.status(200).json(createMutationResponse(updated, 'Table updated')); } catch (error) { next(error); } },
    listSessions: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listSessions({ page: toQueryNumber(req.query['page']) ?? 1, pageSize: toQueryNumber(req.query['pageSize']) ?? 20, sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined, sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined, restaurantId: typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : undefined, outletId: typeof req.query['outletId'] === 'string' ? req.query['outletId'] : undefined, status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined }); res.status(200).json(createListResponse(data.data, data.pagination)); } catch (error) { next(error); } },
    getSession: async (req: Request, res: Response, next: NextFunction) => { try { const session = await useCases.getSession(req.params['id']); if (!session) throw new AppError('NOT_FOUND', 'Session not found.', 404); res.status(200).json(createSingleResponse(session)); } catch (error) { next(error); } },
    createSession: async (req: Request, res: Response, next: NextFunction) => { try { const created = await useCases.createSession(req.body); res.status(201).json(createMutationResponse(created, 'Session created')); } catch (error) { next(error); } },
    closeSession: async (req: Request, res: Response, next: NextFunction) => { try { const closed = await useCases.closeSession(req.params['id']); res.status(200).json(createMutationResponse(closed, 'Session closed')); } catch (error) { next(error); } },
    getPublicOrderingContext: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await resolveSessionForRequest(req))); } catch (error) { next(error); } },
    createPublicSession: async (req: Request, res: Response, next: NextFunction) => { try {
      const channel = await useCases.getChannelByPublicSlug(req.body.channelSlug);
      if (!channel) throw new AppError('NOT_FOUND', 'Channel not found.', 404);
      const tableQrToken = typeof req.body.tableQrToken === 'string' ? req.body.tableQrToken : null;
      const table = tableQrToken ? await useCases.getTableByQrToken(tableQrToken) : null;
      if (tableQrToken && (!table || table.status !== 'ACTIVE')) throw new AppError('NOT_FOUND', 'QR table not found.', 404);
      const created = await useCases.createSession({ restaurantId: channel.restaurantId, outletId: channel.outletId ?? null, channelId: channel.id, tableId: table?.id ?? null, guestName: req.body.guestName ?? null, guestPhone: req.body.guestPhone ?? null, partySize: req.body.partySize ?? null, metadata: req.body.metadata ?? null });
      res.status(201).json(createMutationResponse(created, 'Session created'));
    } catch (error) { next(error); } },
    getPublicSession: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.buildSessionContext(req.params['sessionToken']))); } catch (error) { next(error); } },
    getPublicMenu: async (req: Request, res: Response, next: NextFunction) => { try { const context = await useCases.buildSessionContext(req.params['sessionToken']); res.status(200).json(createSingleResponse(await publicMenu(context))); } catch (error) { next(error); } },
    createPublicOrder: async (req: Request, res: Response, next: NextFunction) => { try {
      const context = await useCases.buildSessionContext(req.params['sessionToken']);
      const restaurant = await new SequelizeRestaurantRepository().findById(context.session.restaurantId);
      const outlet = context.session.outletId ? await new SequelizeOutletRepository().findById(context.session.outletId) : null;
      const workspace = restaurant ? await new SequelizeWorkspaceRepository().findById(restaurant.workspaceId) : null;
      if (!restaurant || !workspace) throw new AppError('NOT_FOUND', 'Restaurant not found.', 404);
      const created = await orders.createOrder({
        ...req.body,
        organizationId: workspace.organizationId,
        workspaceId: restaurant.workspaceId,
        restaurantId: restaurant.id,
        outletId: outlet?.id ?? null,
        orderType: context.channel.channelType === 'QR' ? 'QR_ORDER' : 'ONLINE',
        source: context.channel.channelType === 'QR' ? 'QR' : 'ONLINE',
        tableId: context.table?.id ?? null,
        orderingSessionId: context.session.id,
        idempotencyKey: sessionIdempotencyKey(context.session.id, idempotencyKey(req)),
      }, await actor(req));
      res.status(201).json(createMutationResponse(created, 'Order created'));
    } catch (error) { next(error); } },
  };
}
