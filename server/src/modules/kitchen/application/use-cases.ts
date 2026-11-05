import { Sequelize, Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createAuditService, AuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { Order, OrderItem } from '../../orders/domain/entities';
import { OrderRepository } from '../../orders/domain/repositories';
import { Outlet, Restaurant } from '../../tenancy/domain/entities';
import { createRequestHash, canTransitionKotItemStatus, canTransitionKotStatus, deriveKotStatus, normalizeKotItemStatus, normalizeKotPriority, normalizeKotStatus, periodKey } from './services';
import { Kitchen, KitchenCreateInput, KitchenListQuery, KitchenStation, KitchenStationCreateInput, KitchenStationListQuery, KitchenStationUpdateInput, KitchenUpdateInput, Kot, KotItem, KotItemStatusHistory, KotListQuery, KotPriority, KotStatusHistory, CreateKotInput, TransitionKotInput, TransitionKotItemInput, UpdateKotInput, RequestActorContext } from '../domain/entities';
import { KitchenModuleDependencies, KitchenOrderRepository, KitchenRepository, KitchenScopeLookupRepository, KitchenSettingsRepository, KitchenStationRepository, KotIdempotencyRepository, KotItemRepository, KotItemStatusHistoryRepository, KotNumberCounterRepository, KotRepository, KotStatusHistoryRepository } from '../domain/repositories';
import { OutletSettings, OrderNumberResetFrequency, RestaurantSettings } from '../../restaurant-admin/domain/entities';

function validationError(message: string, details?: Record<string, string[]>): never {
  throw new AppError('VALIDATION_ERROR', message, 400, details ?? {});
}

function getNumberConfig(restaurantSettings: RestaurantSettings | null, outletSettings: OutletSettings | null) {
  const config = outletSettings?.orderNumberConfiguration ?? restaurantSettings?.orderNumberConfiguration;
  return config ?? { prefix: 'KOT-', startingNumber: 1, resetFrequency: 'NEVER' as OrderNumberResetFrequency };
}

async function resolveSettings(dependencies: KitchenModuleDependencies, restaurantId: string, outletId: string): Promise<{ restaurantSettings: RestaurantSettings | null; outletSettings: OutletSettings | null }> {
  return {
    restaurantSettings: await dependencies.settings.findRestaurantSettings(restaurantId),
    outletSettings: await dependencies.settings.findOutletSettings(outletId),
  };
}

function ensureOutletScope(outlet: Outlet | null, restaurant: Restaurant | null, expectedRestaurantId?: string): asserts outlet is Outlet {
  if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
  if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found', 404);
  if (expectedRestaurantId && outlet.restaurantId !== expectedRestaurantId) {
    throw new AppError('VALIDATION_ERROR', 'Outlet does not belong to the requested restaurant.', 400);
  }
}

async function recordAudit(dependencies: KitchenModuleDependencies, input: Parameters<AuditService['record']>[0], transaction: Transaction): Promise<void> {
  await dependencies.audit.record(input, { transaction });
}

function scopeFromOutlet(outletId: string) {
  return { scopeType: 'OUTLET' as const, scopeId: outletId };
}

function actorContext(actor: RequestActorContext) {
  return {
    actorType: actor.authenticatedUserId ? 'USER' as const : 'ANONYMOUS' as const,
    actorUserId: actor.authenticatedUserId ?? null,
    sessionId: actor.sessionId ?? null,
    requestId: actor.requestId ?? null,
    ipAddress: actor.ipAddress ?? null,
    userAgent: actor.userAgent ?? null,
  };
}

function kotCommandRequestHash(command: string, resourceId: string, payload: Record<string, unknown>): string {
  return createRequestHash({ command, resourceId, payload });
}

function kotAuditActionForStatus(status: Kot['status']): 'KOT_QUEUED' | 'KOT_STARTED' | 'KOT_READY' | 'KOT_COMPLETED' | 'KOT_CANCELLED' | 'KOT_VOIDED' {
  if (status === 'QUEUED') return 'KOT_QUEUED';
  if (status === 'IN_PROGRESS') return 'KOT_STARTED';
  if (status === 'READY') return 'KOT_READY';
  if (status === 'COMPLETED') return 'KOT_COMPLETED';
  if (status === 'CANCELLED') return 'KOT_CANCELLED';
  return 'KOT_VOIDED';
}

function kotStatusTimestamp(toStatus: string) {
  const now = new Date();
  if (toStatus === 'QUEUED') return { firedAt: now };
  if (toStatus === 'IN_PROGRESS') return { startedAt: now };
  if (toStatus === 'READY') return { readyAt: now };
  if (toStatus === 'COMPLETED') return { completedAt: now };
  if (toStatus === 'CANCELLED' || toStatus === 'VOIDED') return { cancelledAt: now };
  return {};
}

function kotItemStatusTimestamp(toStatus: string) {
  const now = new Date();
  if (toStatus === 'IN_PROGRESS') return { startedAt: now };
  if (toStatus === 'READY') return { readyAt: now };
  if (toStatus === 'COMPLETED') return { completedAt: now };
  if (toStatus === 'CANCELLED' || toStatus === 'VOIDED') return { cancelledAt: now };
  return {};
}

async function ensureKitchenAndStationOwnership(dependencies: KitchenModuleDependencies, kitchenId: string, outletId: string, stationId: string, transaction: Transaction): Promise<KitchenStation> {
  const kitchen = await dependencies.kitchens.findById(kitchenId, transaction);
  if (!kitchen) throw new AppError('NOT_FOUND', 'Kitchen not found', 404);
  if (kitchen.outletId !== outletId) throw validationError('Kitchen belongs to a different outlet.');
  if (kitchen.status !== 'ACTIVE') throw validationError('Kitchen is inactive.');

  const station = await dependencies.stations.findById(stationId, transaction);
  if (!station) throw new AppError('NOT_FOUND', 'Kitchen station not found', 404);
  if (station.kitchenId !== kitchenId || station.outletId !== outletId) throw validationError('Station must belong to the specified kitchen and outlet.');
  if (station.status !== 'ACTIVE') throw validationError('Kitchen station is inactive.');
  return station;
}

async function loadOrderOrThrow(orders: KitchenOrderRepository, orderId: string, transaction?: Transaction | null): Promise<Order> {
  const order = await orders.findById(orderId, transaction);
  if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
  return order;
}

function assertOrderCanCreateKot(order: Order): void {
  if (order.status === 'CANCELLED' || order.status === 'COMPLETED') {
    throw new AppError('BUSINESS_RULE_VIOLATION', 'KOT cannot be created for a cancelled or completed order.', 400);
  }
  if (!['PLACED', 'CONFIRMED', 'PREPARING', 'READY'].includes(order.status)) {
    throw new AppError('BUSINESS_RULE_VIOLATION', 'Order is not in a kitchen-ready state.', 400);
  }
}

function getKotNumberPeriodKey(resetFrequency: string, timezone: string): string {
  return periodKey(resetFrequency, timezone);
}

function toKotItemSnapshot(item: OrderItem) {
  return (item.modifiers ?? []).map((modifier) => ({
    modifierId: modifier.modifierId ?? null,
    name: modifier.name,
    priceAdjustment: modifier.priceAdjustment,
    quantity: modifier.quantity,
    totalAdjustment: modifier.totalAdjustment,
  }));
}

async function updateDerivedKotStatus(dependencies: KitchenModuleDependencies, kot: Kot, transaction: Transaction, actor: RequestActorContext, reason?: string | null): Promise<Kot> {
  const items = await dependencies.kotItems.listByKot(kot.id, transaction);
  const derivedStatus = deriveKotStatus(items);
  if (derivedStatus === kot.status) return kot;
  const updated = await dependencies.kots.update(kot.id, { status: derivedStatus, ...kotStatusTimestamp(derivedStatus) }, transaction);
  if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update KOT status.', 503);
  await dependencies.kotStatusHistory.create({ kotId: kot.id, fromStatus: kot.status, toStatus: derivedStatus, changedByUserId: actor.authenticatedUserId ?? null, changedAt: new Date(), reason: reason ?? null, requestId: actor.requestId ?? null }, transaction);
  await recordAudit(dependencies, {
    organizationId: kot.organizationId,
    workspaceId: kot.workspaceId,
    restaurantId: kot.restaurantId,
    outletId: kot.outletId,
    actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS',
    actorUserId: actor.authenticatedUserId ?? null,
    sessionId: actor.sessionId ?? null,
    requestId: actor.requestId ?? null,
    action: kotAuditActionForStatus(derivedStatus) as any,
    domain: 'KITCHEN' as any,
    resourceType: 'KOT',
    resourceId: kot.id,
    beforeState: kot,
    afterState: updated,
    scopeType: 'OUTLET',
    scopeId: kot.outletId,
    status: 'SUCCESS',
    ipAddress: actor.ipAddress ?? null,
    userAgent: actor.userAgent ?? null,
  }, transaction);
  return updated;
}

export function createKitchenUseCases(dependencies: KitchenModuleDependencies) {
  return {
    listKitchens: (query: KitchenListQuery) => dependencies.kitchens.list(query),
    getKitchen: async (id: string) => {
      const kitchen = await dependencies.kitchens.findById(id);
      if (!kitchen) throw new AppError('NOT_FOUND', 'Kitchen not found', 404);
      return kitchen;
    },
    createKitchen: async (input: KitchenCreateInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const outlet = await dependencies.scopeLookup.findOutletById(input.outletId);
        if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
        const restaurant = await dependencies.scopeLookup.findRestaurantById(outlet.restaurantId);
        if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found', 404);
        const workspace = await dependencies.scopeLookup.findWorkspaceById(restaurant.workspaceId);
        if (!workspace) throw new AppError('NOT_FOUND', 'Workspace not found', 404);
        ensureOutletScope(outlet, restaurant);
        const current = await dependencies.kitchens.findByCode(outlet.id, input.code, transaction);
        if (current) throw new AppError('RESOURCE_CONFLICT', 'Kitchen code already exists for this outlet.', 409);
        if (input.isDefault) {
          const defaultKitchen = (await dependencies.kitchens.list({ outletId: outlet.id, page: 1, pageSize: 100 })).data.find((kitchen) => kitchen.isDefault);
          if (defaultKitchen) throw new AppError('RESOURCE_CONFLICT', 'A default kitchen already exists for this outlet.', 409);
        }
        const created = await dependencies.kitchens.create({ ...input, organizationId: workspace.organizationId, workspaceId: workspace.id, restaurantId: restaurant.id }, transaction);
        await recordAudit(dependencies, {
          organizationId: workspace.organizationId,
          workspaceId: workspace.id,
          restaurantId: restaurant.id,
          outletId: outlet.id,
          actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: actor.authenticatedUserId ?? null,
          sessionId: actor.sessionId ?? null,
          requestId: actor.requestId ?? null,
          action: 'KITCHEN_CREATED' as any,
          domain: 'KITCHEN' as any,
          resourceType: 'KITCHEN',
          resourceId: created.id,
          scopeType: 'OUTLET',
          scopeId: outlet.id,
          status: 'SUCCESS',
          ipAddress: actor.ipAddress ?? null,
          userAgent: actor.userAgent ?? null,
          afterState: created,
        }, transaction);
        return created;
      });
    },
    updateKitchen: async (id: string, input: KitchenUpdateInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const current = await dependencies.kitchens.findById(id, transaction);
        if (!current) throw new AppError('NOT_FOUND', 'Kitchen not found', 404);
        if (input.code && input.code !== current.code) {
          const duplicate = await dependencies.kitchens.findByCode(current.outletId, input.code, transaction);
          if (duplicate && duplicate.id !== current.id) throw new AppError('RESOURCE_CONFLICT', 'Kitchen code already exists for this outlet.', 409);
        }
        if (input.isDefault) {
          const defaultKitchen = (await dependencies.kitchens.list({ outletId: current.outletId, page: 1, pageSize: 100 })).data.find((kitchen) => kitchen.isDefault && kitchen.id !== current.id);
          if (defaultKitchen) throw new AppError('RESOURCE_CONFLICT', 'A default kitchen already exists for this outlet.', 409);
        }
        const updated = await dependencies.kitchens.update(id, input, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update kitchen.', 503);
        await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KITCHEN_UPDATED' as any, domain: 'KITCHEN' as any, resourceType: 'KITCHEN', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated }, transaction);
        return updated;
      });
    },
    listStations: (query: KitchenStationListQuery) => dependencies.stations.list(query),
    getStation: async (id: string) => {
      const station = await dependencies.stations.findById(id);
      if (!station) throw new AppError('NOT_FOUND', 'Kitchen station not found', 404);
      return station;
    },
    createStation: async (input: KitchenStationCreateInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const kitchen = await dependencies.kitchens.findById(input.kitchenId, transaction);
        if (!kitchen) throw new AppError('NOT_FOUND', 'Kitchen not found', 404);
        if (kitchen.status !== 'ACTIVE') throw validationError('Kitchen is inactive.');
        if ((input.displayOrder ?? 0) < 0) throw validationError('displayOrder must be non-negative.', { displayOrder: ['displayOrder must be non-negative.'] });
        const duplicate = await dependencies.stations.findByCode(kitchen.id, input.code, transaction);
        if (duplicate) throw new AppError('RESOURCE_CONFLICT', 'Station code already exists for this kitchen.', 409);
        const created = await dependencies.stations.create({ ...input, organizationId: kitchen.organizationId, workspaceId: kitchen.workspaceId, restaurantId: kitchen.restaurantId, outletId: kitchen.outletId }, transaction);
        await recordAudit(dependencies, { organizationId: kitchen.organizationId, workspaceId: kitchen.workspaceId, restaurantId: kitchen.restaurantId, outletId: kitchen.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KITCHEN_STATION_CREATED' as any, domain: 'KITCHEN' as any, resourceType: 'KITCHEN_STATION', resourceId: created.id, scopeType: 'OUTLET', scopeId: kitchen.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, afterState: created }, transaction);
        return created;
      });
    },
    updateStation: async (id: string, input: KitchenStationUpdateInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const current = await dependencies.stations.findById(id, transaction);
        if (!current) throw new AppError('NOT_FOUND', 'Kitchen station not found', 404);
        if (input.displayOrder !== undefined && input.displayOrder < 0) throw validationError('displayOrder must be non-negative.', { displayOrder: ['displayOrder must be non-negative.'] });
        if (input.code && input.code !== current.code) {
          const duplicate = await dependencies.stations.findByCode(current.kitchenId, input.code, transaction);
          if (duplicate && duplicate.id !== current.id) throw new AppError('RESOURCE_CONFLICT', 'Station code already exists for this kitchen.', 409);
        }
        const updated = await dependencies.stations.update(id, input, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update kitchen station.', 503);
        await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KITCHEN_STATION_UPDATED' as any, domain: 'KITCHEN' as any, resourceType: 'KITCHEN_STATION', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated }, transaction);
        return updated;
      });
    },
    createKot: async (input: CreateKotInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const order = await loadOrderOrThrow(dependencies.orders, input.orderId, transaction);
        const kitchen = await dependencies.kitchens.findById(input.kitchenId, transaction);
        if (!kitchen) throw new AppError('NOT_FOUND', 'Kitchen not found', 404);
        if (kitchen.outletId !== order.outletId) throw validationError('Kitchen must belong to the same outlet as the order.');
        if (kitchen.status !== 'ACTIVE') throw validationError('Kitchen is inactive.');
        assertOrderCanCreateKot(order);

        const outletSettings = await dependencies.settings.findOutletSettings(order.outletId);
        const restaurantSettings = await dependencies.settings.findRestaurantSettings(order.restaurantId);
        if (outletSettings?.kitchenConfiguration?.kotEnabled === false) throw validationError('KOTs are disabled for this outlet.');

        const requestHash = input.idempotencyKey ? createRequestHash({ ...input, idempotencyKey: undefined }) : null;
        if (input.idempotencyKey) {
          const existingIdempotency = await dependencies.idempotency.findByKey({ outletId: kitchen.outletId, idempotencyKey: input.idempotencyKey }, transaction);
          if (existingIdempotency) {
            if (existingIdempotency.requestHash !== requestHash) throw new AppError('RESOURCE_CONFLICT', 'Idempotency key was already used for a different KOT payload.', 409);
            if (existingIdempotency.kotId) {
              const existing = await dependencies.kots.findById(existingIdempotency.kotId, transaction);
              if (existing) return existing;
            }
          }
        }

        const numberConfig = getNumberConfig(restaurantSettings, outletSettings);
        const nextNumber = await dependencies.counters.allocateNextNumber({ outletId: order.outletId, resetFrequency: numberConfig.resetFrequency, periodKey: getKotNumberPeriodKey(numberConfig.resetFrequency, outletSettings?.timezone ?? restaurantSettings?.timezone ?? 'UTC'), prefix: numberConfig.prefix ?? 'KOT-', startingNumber: numberConfig.startingNumber ?? 1 }, transaction);
        const kotNumber = `${numberConfig.prefix ?? 'KOT-'}${nextNumber}`;

        const orderItemsById = new Map((order.items ?? []).map((item) => [item.id, item]));
        const kotItems = [] as Array<{
          orderItemId: string;
          menuItemId: string | null;
          stationId: string;
          itemNameSnapshot: string;
          quantity: number;
          modifierSnapshot: Record<string, unknown>[];
          specialInstructions?: string | null;
          status: 'QUEUED';
          priority: KotPriority;
          startedAt?: Date | null;
          readyAt?: Date | null;
          completedAt?: Date | null;
          cancelledAt?: Date | null;
        }>;
        for (const item of input.items) {
          const orderItem = orderItemsById.get(item.orderItemId);
          if (!orderItem) throw validationError('Selected order item does not belong to the order.', { orderItemId: ['Selected order item does not belong to the order.'] });
          const station = await ensureKitchenAndStationOwnership(dependencies, kitchen.id, kitchen.outletId, item.stationId, transaction);
          kotItems.push({ orderItemId: orderItem.id, menuItemId: orderItem.menuItemId ?? null, stationId: station.id, itemNameSnapshot: orderItem.variantName ? `${orderItem.name} - ${orderItem.variantName}` : orderItem.name, quantity: orderItem.quantity, modifierSnapshot: toKotItemSnapshot(orderItem) as Record<string, unknown>[], specialInstructions: item.specialInstructions ?? orderItem.notes ?? null, status: 'QUEUED', priority: normalizeKotPriority(item.priority ?? input.priority ?? 'NORMAL') });
        }

        const created = await dependencies.kots.create({
          ...input,
          organizationId: kitchen.organizationId,
          workspaceId: kitchen.workspaceId,
          restaurantId: kitchen.restaurantId,
          outletId: kitchen.outletId,
          orderType: order.orderType,
          source: order.source,
          tableReference: input.tableReference ?? order.tableId ?? null,
          kotNumber,
          status: 'DRAFT',
          reprintCount: 0,
        }, transaction);
        const createdItems = await dependencies.kotItems.createMany(kotItems.map((kotItem) => ({ kotId: created.id, ...kotItem })), transaction);
        const queued = await dependencies.kots.update(created.id, { status: 'QUEUED', ...kotStatusTimestamp('QUEUED') }, transaction);
        if (!queued) throw new AppError('DATABASE_ERROR', 'Unable to update KOT status.', 503);
        await dependencies.kotStatusHistory.create({ kotId: created.id, fromStatus: 'DRAFT', toStatus: 'QUEUED', changedByUserId: actor.authenticatedUserId ?? null, changedAt: new Date(), reason: 'KOT_CREATED', requestId: actor.requestId ?? null }, transaction);
        await recordAudit(dependencies, { organizationId: kitchen.organizationId, workspaceId: kitchen.workspaceId, restaurantId: kitchen.restaurantId, outletId: kitchen.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KOT_CREATED' as any, domain: 'KITCHEN' as any, resourceType: 'KOT', resourceId: created.id, scopeType: 'OUTLET', scopeId: kitchen.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, afterState: queued, metadata: { kotNumber, orderId: order.id, items: createdItems.length } }, transaction);
        await recordAudit(dependencies, { organizationId: kitchen.organizationId, workspaceId: kitchen.workspaceId, restaurantId: kitchen.restaurantId, outletId: kitchen.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KOT_QUEUED' as any, domain: 'KITCHEN' as any, resourceType: 'KOT', resourceId: created.id, scopeType: 'OUTLET', scopeId: kitchen.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, afterState: queued, metadata: { kotNumber, orderId: order.id } }, transaction);

        if (input.idempotencyKey) {
          await dependencies.idempotency.create({ outletId: kitchen.outletId, idempotencyKey: input.idempotencyKey, requestHash: requestHash ?? createRequestHash(input) }, transaction);
          await dependencies.idempotency.linkKot({ outletId: kitchen.outletId, idempotencyKey: input.idempotencyKey, kotId: created.id }, transaction);
        }

        return queued;
      });
    },
    getKot: async (id: string) => {
      const kot = await dependencies.kots.findById(id);
      if (!kot) throw new AppError('NOT_FOUND', 'KOT not found', 404);
      return kot;
    },
    getKotItem: async (id: string) => {
      const item = await dependencies.kotItems.findById(id);
      if (!item) throw new AppError('NOT_FOUND', 'KOT item not found', 404);
      return item;
    },
    listKots: (query: KotListQuery) => dependencies.kots.list(query),
    getKotItems: (kotId: string) => dependencies.kotItems.listByKot(kotId),
    getKotStatusHistory: (kotId: string) => dependencies.kotStatusHistory.listByKot(kotId),
    getKotItemStatusHistory: (kotItemId: string) => dependencies.kotItemStatusHistory.listByKotItem(kotItemId),
    updateKot: async (id: string, input: UpdateKotInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const current = await dependencies.kots.findByIdForUpdate(id, transaction);
        if (!current) throw new AppError('NOT_FOUND', 'KOT not found', 404);
        const updated = await dependencies.kots.update(id, input, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update KOT.', 503);
        await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KOT_UPDATED' as any, domain: 'KITCHEN' as any, resourceType: 'KOT', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated }, transaction);
        return updated;
      });
    },
    transitionKot: async (input: TransitionKotInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const current = await dependencies.kots.findByIdForUpdate(input.kotId, transaction);
        if (!current) throw new AppError('NOT_FOUND', 'KOT not found', 404);
        const requestHash = input.idempotencyKey ? kotCommandRequestHash('transitionKot', current.id, { toStatus: input.toStatus, reason: input.reason ?? null }) : null;
        if (input.idempotencyKey) {
          const existingIdempotency = await dependencies.idempotency.findByKey({ outletId: current.outletId, idempotencyKey: input.idempotencyKey }, transaction);
          if (existingIdempotency) {
            if (existingIdempotency.requestHash !== requestHash) throw new AppError('RESOURCE_CONFLICT', 'Idempotency key was already used for a different KOT command payload.', 409);
            if (existingIdempotency.kotId) {
              const existing = await dependencies.kots.findById(existingIdempotency.kotId, transaction);
              if (existing) return existing;
            }
            throw new AppError('RESOURCE_CONFLICT', 'Idempotency key is already in use for this KOT command.', 409);
          }
          await dependencies.idempotency.create({ outletId: current.outletId, idempotencyKey: input.idempotencyKey, requestHash: requestHash ?? kotCommandRequestHash('transitionKot', current.id, { toStatus: input.toStatus, reason: input.reason ?? null }) }, transaction);
        }
        if (!canTransitionKotStatus(current.status, input.toStatus)) throw new AppError('BUSINESS_RULE_VIOLATION', 'Invalid KOT status transition.', 400);
        const updated = await dependencies.kots.update(current.id, { status: input.toStatus, ...kotStatusTimestamp(input.toStatus) }, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update KOT status.', 503);
        await dependencies.kotStatusHistory.create({ kotId: current.id, fromStatus: current.status, toStatus: input.toStatus, changedByUserId: actor.authenticatedUserId ?? null, changedAt: new Date(), reason: input.reason ?? null, requestId: actor.requestId ?? null }, transaction);
        await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: kotAuditActionForStatus(input.toStatus) as any, domain: 'KITCHEN' as any, resourceType: 'KOT', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated, metadata: { reason: input.reason ?? null } }, transaction);
        if (input.idempotencyKey) {
          await dependencies.idempotency.linkKot({ outletId: current.outletId, idempotencyKey: input.idempotencyKey, kotId: current.id }, transaction);
        }
        return updated;
      });
    },
    reprintKot: async (id: string, actor: RequestActorContext, idempotencyKey?: string | null) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const current = await dependencies.kots.findByIdForUpdate(id, transaction);
        if (!current) throw new AppError('NOT_FOUND', 'KOT not found', 404);
        const requestHash = idempotencyKey ? kotCommandRequestHash('reprintKot', current.id, {}) : null;
        if (idempotencyKey) {
          const existingIdempotency = await dependencies.idempotency.findByKey({ outletId: current.outletId, idempotencyKey }, transaction);
          if (existingIdempotency) {
            if (existingIdempotency.requestHash !== requestHash) throw new AppError('RESOURCE_CONFLICT', 'Idempotency key was already used for a different KOT command payload.', 409);
            if (existingIdempotency.kotId) {
              const existing = await dependencies.kots.findById(existingIdempotency.kotId, transaction);
              if (existing) return existing;
            }
            throw new AppError('RESOURCE_CONFLICT', 'Idempotency key is already in use for this KOT command.', 409);
          }
          await dependencies.idempotency.create({ outletId: current.outletId, idempotencyKey, requestHash: requestHash ?? kotCommandRequestHash('reprintKot', current.id, {}) }, transaction);
        }
        const updated = await dependencies.kots.update(current.id, { reprintCount: (current.reprintCount ?? 0) + 1 }, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to reprint KOT.', 503);
        await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KOT_REPRINTED' as any, domain: 'KITCHEN' as any, resourceType: 'KOT', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated, metadata: { reprintCount: updated.reprintCount } }, transaction);
        if (idempotencyKey) {
          await dependencies.idempotency.linkKot({ outletId: current.outletId, idempotencyKey, kotId: current.id }, transaction);
        }
        return updated;
      });
    },
    voidKot: async (id: string, reason: string, actor: RequestActorContext, idempotencyKey?: string | null) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const current = await dependencies.kots.findByIdForUpdate(id, transaction);
        if (!current) throw new AppError('NOT_FOUND', 'KOT not found', 404);
        if (!reason) throw validationError('Void reason is required.');
        const requestHash = idempotencyKey ? kotCommandRequestHash('voidKot', current.id, { reason }) : null;
        if (idempotencyKey) {
          const existingIdempotency = await dependencies.idempotency.findByKey({ outletId: current.outletId, idempotencyKey }, transaction);
          if (existingIdempotency) {
            if (existingIdempotency.requestHash !== requestHash) throw new AppError('RESOURCE_CONFLICT', 'Idempotency key was already used for a different KOT command payload.', 409);
            if (existingIdempotency.kotId) {
              const existing = await dependencies.kots.findById(existingIdempotency.kotId, transaction);
              if (existing) return existing;
            }
            throw new AppError('RESOURCE_CONFLICT', 'Idempotency key is already in use for this KOT command.', 409);
          }
          await dependencies.idempotency.create({ outletId: current.outletId, idempotencyKey, requestHash: requestHash ?? kotCommandRequestHash('voidKot', current.id, { reason }) }, transaction);
        }
        if (!canTransitionKotStatus(current.status, 'VOIDED')) throw new AppError('BUSINESS_RULE_VIOLATION', 'Invalid KOT status transition.', 400);
        const updated = await dependencies.kots.update(current.id, { status: 'VOIDED', voidReason: reason, ...kotStatusTimestamp('VOIDED') }, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to void KOT.', 503);
        await dependencies.kotStatusHistory.create({ kotId: current.id, fromStatus: current.status, toStatus: 'VOIDED', changedByUserId: actor.authenticatedUserId ?? null, changedAt: new Date(), reason, requestId: actor.requestId ?? null }, transaction);
        await recordAudit(dependencies, { organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: current.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KOT_VOIDED' as any, domain: 'KITCHEN' as any, resourceType: 'KOT', resourceId: current.id, scopeType: 'OUTLET', scopeId: current.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated, metadata: { reason } }, transaction);
        if (idempotencyKey) {
          await dependencies.idempotency.linkKot({ outletId: current.outletId, idempotencyKey, kotId: current.id }, transaction);
        }
        return updated;
      });
    },
    transitionKotItem: async (input: TransitionKotItemInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const itemReference = await dependencies.kotItems.findById(input.kotItemId, transaction);
        if (!itemReference) throw new AppError('NOT_FOUND', 'KOT item not found', 404);
        const kot = await dependencies.kots.findByIdForUpdate(itemReference.kotId, transaction);
        if (!kot) throw new AppError('DATABASE_ERROR', 'Unable to load parent KOT.', 503);
        const current = await dependencies.kotItems.findByIdForUpdate(input.kotItemId, transaction);
        if (!current) throw new AppError('NOT_FOUND', 'KOT item not found', 404);
        if (!canTransitionKotItemStatus(current.status, input.toStatus)) throw new AppError('BUSINESS_RULE_VIOLATION', 'Invalid KOT item status transition.', 400);
        const updated = await dependencies.kotItems.update(current.id, { status: input.toStatus, ...kotItemStatusTimestamp(input.toStatus) }, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update KOT item status.', 503);
        await dependencies.kotItemStatusHistory.create({ kotItemId: current.id, fromStatus: current.status, toStatus: input.toStatus, changedByUserId: actor.authenticatedUserId ?? null, changedAt: new Date(), reason: input.reason ?? null, requestId: actor.requestId ?? null }, transaction);
        const synced = await updateDerivedKotStatus(dependencies, kot, transaction, actor, input.reason ?? null);
        await recordAudit(dependencies, { organizationId: kot.organizationId, workspaceId: kot.workspaceId, restaurantId: kot.restaurantId, outletId: kot.outletId, actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'KOT_ITEM_STATUS_CHANGED' as any, domain: 'KITCHEN' as any, resourceType: 'KOT_ITEM', resourceId: current.id, scopeType: 'OUTLET', scopeId: kot.outletId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, beforeState: current, afterState: updated, metadata: { kotId: kot.id, kotStatus: synced.status } }, transaction);
        return updated;
      });
    },
    getKitchenQueue: (query: KotListQuery) => dependencies.kots.list({ ...query, status: query.status ?? undefined, sortBy: query.sortBy ?? 'priority', sortOrder: query.sortOrder ?? 'asc' }),
  };
}
