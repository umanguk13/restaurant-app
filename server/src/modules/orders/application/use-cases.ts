import { Sequelize, Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createAuditService, AuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { createRequestHash, normalizeItemDisplayOrder, normalizeModifierQuantity, normalizeQuantity, orderPeriodKey, canTransitionOrderStatus, parseMoney, formatMoney, addMoney, subtractMoney, multiplyMoney, normalizeDiscountAmount, percentageOfAmount, allocateMoney } from './services';
import { Order, OrderDiscountInput, OrderItemInput, OrderItemModifierInput, OrderPaymentInput, OrderSource, OrderStatus, OrderType, CreateOrderInput, UpdateOrderInput, TransitionOrderStatusInput, RequestActorContext, ListOrdersQuery } from '../domain/entities';
import { OrderCatalogRepository, OrderDiscountRepository, OrderIdempotencyRepository, OrderItemModifierRepository, OrderItemRepository, OrderNumberCounterRepository, OrderPaymentRepository, OrderRepository, OrderScopeLookupRepository, OrderSettingsRepository, OrderStatusHistoryRepository, OrderTaxRepository } from '../domain/repositories';
import { RestaurantSettings, OutletSettings, OrderNumberResetFrequency } from '../../restaurant-admin/domain/entities';
import { AppConfig } from '../../../config/app.config';
import { OrderModel } from '../infrastructure/models';
import { createDomainEvent } from '../../integration/domain/events';
import { IntegrationEventPublisher } from '../../integration/application/dispatcher';
import { OrderPaymentFinancialDisposition } from '../../payments/domain/entities';

export interface OrdersUseCaseDependencies {
  sequelize: Sequelize;
  orders: OrderRepository;
  items: OrderItemRepository;
  itemModifiers: OrderItemModifierRepository;
  discounts: OrderDiscountRepository;
  taxes: OrderTaxRepository;
  payments: OrderPaymentRepository;
  history: OrderStatusHistoryRepository;
  counters: OrderNumberCounterRepository;
  idempotency: OrderIdempotencyRepository;
  catalog: OrderCatalogRepository;
  scopeLookup: OrderScopeLookupRepository;
  settings: OrderSettingsRepository;
  audit: AuditService;
  integrationPublisher?: IntegrationEventPublisher;
  consumeCompletedOrder?: (order: Order, actor: RequestActorContext, transaction: Transaction) => Promise<void>;
  reverseCompletedOrderConsumption?: (
    orderId: string,
    actor: RequestActorContext,
    transaction: Transaction,
  ) => Promise<{ id: string } | null>;
  getOrderFinancialDisposition?: (orderId: string) => Promise<OrderPaymentFinancialDisposition>;
  prepareCompletedOrderFinancialDisposition?: (
    order: Order,
    reason: string | null,
    actor: RequestActorContext,
    transaction: Transaction,
  ) => Promise<OrderPaymentFinancialDisposition>;
}

export interface OrderSnapshotLine extends Omit<OrderItemInput, 'modifiers'> {
  sku: string;
  name: string;
  description?: string | null;
  unitPrice: string;
  lineSubtotal: string;
  discountAmount: string;
  taxAmount: string;
  lineTotal: string;
}

interface ResolvedModifier {
  modifierId: string;
  name: string;
  priceAdjustment: string;
  quantity: number;
  totalAdjustment: string;
}

interface ResolvedOrderItemSnapshot extends OrderSnapshotLine {
  modifiers: ResolvedModifier[];
  taxCategoryId?: string | null;
}

export interface CalculatedOrderSnapshot {
  items: ResolvedOrderItemSnapshot[];
  discounts: Array<OrderDiscountInput & { amount: string }>;
  taxes: Array<{ taxCategoryId?: string | null; name: string; rate: string; taxableAmount: string; amount: string }>;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  serviceChargeTotal: string;
  roundingAdjustment: string;
  grandTotal: string;
  currency: string;
}

function throwValidation(message: string, details?: Record<string, string[]>): never {
  throw new AppError('VALIDATION_ERROR', message, 400, details ?? {});
}

function isOrderIdempotencyUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    constraint?: unknown;
    parent?: { constraint?: unknown };
    original?: { constraint?: unknown };
  };
  return [
    candidate.constraint,
    candidate.parent?.constraint,
    candidate.original?.constraint,
  ].includes('order_idempotency_keys_unique') ||
    [
      candidate.constraint,
      candidate.parent?.constraint,
      candidate.original?.constraint,
    ].includes('order_idempotency_keys_scope_unique_idx');
}

function ensureAllowedOrderTypeEnabled(orderType: string, settings: RestaurantSettings | OutletSettings | null, outletSettings?: OutletSettings | null): void {
  const service = settings?.serviceConfiguration ?? null;
  const online = (settings as RestaurantSettings | null)?.onlineOrderingConfiguration ?? null;
  const qr = (settings as RestaurantSettings | null)?.qrConfiguration ?? null;

  const allowed = {
    DINE_IN: service?.dineIn ?? true,
    TAKEAWAY: service?.takeaway ?? true,
    DELIVERY: (service?.delivery ?? false) || (online?.deliveryEnabled ?? false),
    PICKUP: (service?.pickup ?? false) || (online?.pickupEnabled ?? false),
    ONLINE: (online?.enabled ?? false) && (online?.acceptOrders ?? false),
    QR_ORDER: (service?.qrOrdering ?? false) || (qr?.qrOrderingEnabled ?? false) || (outletSettings?.qrConfiguration?.qrOrderingEnabled ?? false),
  } as Record<string, boolean>;

  if (!allowed[orderType]) {
    throwValidation('Requested order type is disabled for the current restaurant or outlet.', { orderType: ['Requested order type is disabled.'] });
  }
}

function normalizeOrderType(orderType: string): OrderType {
  const allowed = new Set(['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER']);
  if (!allowed.has(orderType)) throwValidation('Invalid order type.', { orderType: ['Invalid order type.'] });
  return orderType as OrderType;
}

function normalizeSource(source: string): OrderSource {
  const allowed = new Set(['POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN']);
  if (!allowed.has(source)) throwValidation('Invalid order source.', { source: ['Invalid order source.'] });
  return source as OrderSource;
}

function normalizeDiscountType(value: string): 'PERCENTAGE' | 'FIXED' {
  if (value !== 'PERCENTAGE' && value !== 'FIXED') {
    throwValidation('Invalid discount type.', { type: ['Invalid discount type.'] });
  }
  return value;
}

async function resolveSettings(dependencies: OrdersUseCaseDependencies, restaurantId: string, outletId?: string | null, transaction?: Transaction) {
  const restaurantSettings = await dependencies.settings.findRestaurantSettings(restaurantId, transaction);
  const outletSettings = outletId ? await dependencies.settings.findOutletSettings(outletId, transaction) : null;
  return { restaurantSettings, outletSettings };
}

function effectiveCurrency(restaurantSettings: RestaurantSettings | null, outletSettings: OutletSettings | null, fallback = 'USD'): string {
  return outletSettings?.currency ?? restaurantSettings?.currency ?? fallback;
}

function effectiveTimezone(restaurantSettings: RestaurantSettings | null, outletSettings: OutletSettings | null): string {
  return outletSettings?.timezone ?? restaurantSettings?.timezone ?? 'UTC';
}

function effectiveOrderNumberConfig(restaurantSettings: RestaurantSettings | null, outletSettings: OutletSettings | null) {
  return outletSettings?.orderNumberConfiguration ?? restaurantSettings?.orderNumberConfiguration ?? { prefix: 'ORD-', startingNumber: 1, resetFrequency: 'NEVER' as OrderNumberResetFrequency };
}

function effectiveTaxConfig(restaurantSettings: RestaurantSettings | null, outletSettings: OutletSettings | null) {
  return outletSettings?.serviceConfiguration ? restaurantSettings?.taxConfiguration : restaurantSettings?.taxConfiguration;
}

function integrationContext(order: Order, actor: RequestActorContext) {
  const timestamp = new Date().toISOString();
  return {
    requestId: actor.requestId ?? 'unknown',
    correlationId: actor.correlationId ?? actor.requestId ?? order.id,
    causationId: null,
    organizationId: order.organizationId,
    workspaceId: order.workspaceId,
    restaurantId: order.restaurantId,
    outletId: order.outletId ?? null,
    userId: actor.authenticatedUserId ?? null,
    sessionId: actor.sessionId ?? null,
    source: 'orders',
    timestamp,
    idempotencyKey: null,
  };
}

async function validateItemAndBuildLine(dependencies: OrdersUseCaseDependencies, itemInput: OrderItemInput, restaurantId: string, outletId?: string | null, transaction?: Transaction, isAggregatorIngress = false): Promise<ResolvedOrderItemSnapshot> {
  const menuItem = await dependencies.catalog.findMenuItem(itemInput.menuItemId, transaction);
  if (!menuItem) throwValidation('Menu item not found.', { menuItemId: ['Menu item not found.'] });
  if (menuItem.restaurantId !== restaurantId) throwValidation('Menu item does not belong to the selected restaurant.', { menuItemId: ['Menu item does not belong to the selected restaurant.'] });
  if (menuItem.status !== 'ACTIVE') throwValidation('Menu item is inactive.', { menuItemId: ['Menu item is inactive.'] });
  if (!menuItem.isAvailable) throwValidation('Menu item is unavailable.', { menuItemId: ['Menu item is unavailable.'] });

  const activeVariants = isAggregatorIngress ? [] : await dependencies.catalog.findActiveVariants(itemInput.menuItemId, transaction);
  let variant = null;
  if (itemInput.variantId) {
    variant = await dependencies.catalog.findMenuItemVariant({ menuItemId: itemInput.menuItemId, variantId: itemInput.variantId }, transaction);
    if (!variant) throwValidation('Menu item variant is unavailable.', { variantId: ['Select an active variant for this menu item.'] });
  } else if (activeVariants.length > 0) {
    throwValidation('A menu item variant is required.', { variantId: ['Select an active variant for this menu item.'] });
  }

  const availability = await dependencies.catalog.findAvailability({ menuItemId: itemInput.menuItemId, outletId: outletId ?? null }, transaction);
  if (!isAggregatorIngress && outletId && (!availability || !availability.isAvailable)) {
    throwValidation('Menu item is not assigned and available at the selected outlet.', { menuItemId: ['Menu item must be explicitly assigned to this outlet.'] });
  }
  if (availability && !availability.isAvailable) {
    throwValidation('Menu item is unavailable for the selected outlet.', { menuItemId: ['Menu item is unavailable for the selected outlet.'] });
  }

  const price = await dependencies.catalog.findMenuItemPrice({
    menuItemId: itemInput.menuItemId,
    variantId: variant?.id ?? null,
    restaurantId,
    outletId: outletId ?? null,
    ...(isAggregatorIngress ? { pricingModeOverride: 'COMMON_WITH_OVERRIDES' as const } : {}),
  }, transaction);
  if (!price) throwValidation('Menu item price is unavailable.', { menuItemId: ['Menu item price is unavailable.'] });

  const quantity = normalizeQuantity(itemInput.quantity);
  const modifiers = itemInput.modifiers ?? [];
  const attachedGroups = await dependencies.catalog.findAttachedModifierGroups(itemInput.menuItemId, transaction);
  const groups = new Map<string, { maxSelections: number; minSelections: number; isRequired: boolean; selectionType: 'SINGLE' | 'MULTIPLE'; restaurantId: string }>();
  for (const groupRef of attachedGroups) {
    const group = await dependencies.catalog.findModifierGroup(groupRef.modifierGroupId, transaction);
    if (group && group.restaurantId !== menuItem.restaurantId) {
      throwValidation('Modifier group does not belong to the selected restaurant.', { modifiers: ['Modifier group does not belong to the selected restaurant.'] });
    }
    if (group && group.status === 'ACTIVE') {
      groups.set(group.id, { maxSelections: group.maxSelections, minSelections: group.minSelections, isRequired: group.isRequired, selectionType: group.selectionType, restaurantId: group.restaurantId });
    }
  }

  const resolvedModifiers: ResolvedModifier[] = [];
  const selectionCountByGroup = new Map<string, number>();
  for (const modifierInput of modifiers) {
    const modifier = await dependencies.catalog.findModifier(modifierInput.modifierId, transaction);
    if (!modifier) throwValidation('Modifier not found.', { modifierId: ['Modifier not found.'] });
    const group = await dependencies.catalog.findModifierGroup(modifier.modifierGroupId, transaction);
    if (!group) throwValidation('Modifier group not found.', { modifierId: ['Modifier group not found.'] });
    if (!groups.has(group.id)) {
      throwValidation('Modifier group is not attached to the selected menu item.', { modifierId: ['Modifier group is not attached to the selected menu item.'] });
    }
    if (group.restaurantId !== menuItem.restaurantId) {
      throwValidation('Modifier group does not belong to the selected restaurant.', { modifierId: ['Modifier group does not belong to the selected restaurant.'] });
    }
    if (group.status !== 'ACTIVE' || modifier.status !== 'ACTIVE') {
      throwValidation('Modifier is inactive.', { modifierId: ['Modifier is inactive.'] });
    }
    const quantityValue = normalizeModifierQuantity(modifierInput.quantity);
    const totalAdjustment = formatMoney(parseMoney(modifier.priceAdjustment) * BigInt(quantityValue));
    const selectedIds = resolvedModifiers.filter((entry) => entry.modifierId === modifier.id);
    if (!isAggregatorIngress && selectedIds.length > 0) throwValidation('A modifier can only be selected once per item.', { modifiers: ['Duplicate modifier selections are not allowed.'] });
    selectionCountByGroup.set(group.id, (selectionCountByGroup.get(group.id) ?? 0) + 1);
    resolvedModifiers.push({ modifierId: modifier.id, name: modifier.name, priceAdjustment: String(modifier.priceAdjustment), quantity: quantityValue, totalAdjustment });
  }

  for (const [groupId, group] of groups.entries()) {
    const selected = selectionCountByGroup.get(groupId) ?? 0;
    const minimumSelections = isAggregatorIngress ? group.minSelections : Math.max(group.minSelections, group.isRequired ? 1 : 0);
    if ((group.isRequired || (!isAggregatorIngress && group.minSelections > 0)) && selected < minimumSelections) {
      throwValidation('Required modifier group selections are missing.', { modifiers: ['Required modifier group selections are missing.'] });
    }
    if (selected > group.maxSelections) {
      throwValidation('Modifier selection exceeds the allowed maximum.', { modifiers: ['Modifier selection exceeds the allowed maximum.'] });
    }
    if (!isAggregatorIngress && group.selectionType === 'SINGLE' && selected > 1) {
      throwValidation('Only one modifier may be selected from this group.', { modifiers: ['Only one modifier may be selected from this group.'] });
    }
  }

  const unitPrice = String(price.price);
  const lineSubtotal = multiplyMoney(unitPrice, quantity);
  const modifierTotal = resolvedModifiers.reduce((sum, modifier) => sum + parseMoney(modifier.totalAdjustment), 0n);
  const lineTotal = formatMoney(parseMoney(lineSubtotal) + modifierTotal);

  return {
    menuItemId: menuItem.id,
    variantId: variant?.id ?? null,
    variantName: variant?.name ?? null,
    variantSku: variant?.sku ?? null,
    quantity,
    notes: itemInput.notes ?? null,
    displayOrder: itemInput.displayOrder ?? 0,
    sku: variant?.sku ?? menuItem.sku,
    name: menuItem.name,
    description: menuItem.description ?? null,
    unitPrice,
    lineSubtotal,
    discountAmount: '0.00',
    taxAmount: '0.00',
    lineTotal,
    modifiers: resolvedModifiers,
  };
}

function grossLineSubtotal(item: Pick<ResolvedOrderItemSnapshot, 'lineSubtotal' | 'modifiers'>): string {
  const modifierTotal = item.modifiers.reduce((sum, modifier) => addMoney([sum, modifier.totalAdjustment]), '0.00');
  return addMoney([item.lineSubtotal, modifierTotal]);
}

function buildTaxLines(items: ResolvedOrderItemSnapshot[], taxConfig: RestaurantSettings['taxConfiguration'] | OutletSettings['qrConfiguration'] | null, taxCategoryLookup: Map<string, { id: string; name: string; rate: string }>): Array<{ taxCategoryId?: string | null; name: string; rate: string; taxableAmount: string; amount: string }> {
  const grouped = new Map<string, { taxCategoryId?: string | null; name: string; rate: string; taxableAmount: string }>();
  for (const item of items) {
    const menuItemTaxCategoryId = (item as any).taxCategoryId as string | null | undefined;
    let name = 'Tax';
    let rate = '0';
    let taxKey = 'default';
    if (menuItemTaxCategoryId && taxCategoryLookup.has(menuItemTaxCategoryId)) {
      const taxCategory = taxCategoryLookup.get(menuItemTaxCategoryId)!;
      name = taxCategory.name;
      rate = taxCategory.rate;
      taxKey = menuItemTaxCategoryId;
    } else if (taxConfig && (taxConfig as any).defaultTaxRate !== undefined) {
      rate = String((taxConfig as any).defaultTaxRate);
      name = 'Default Tax';
    }
    const taxableAmount = subtractMoney(grossLineSubtotal(item), item.discountAmount);
    const current = grouped.get(taxKey);
    grouped.set(taxKey, {
      taxCategoryId: menuItemTaxCategoryId ?? null,
      name,
      rate,
      taxableAmount: current ? addMoney([current.taxableAmount, taxableAmount]) : taxableAmount,
    });
  }

  return Array.from(grouped.values()).map((group) => ({
    ...group,
    amount: percentageOfAmount(group.taxableAmount, group.rate),
  }));
}

function calculateSnapshot(items: ResolvedOrderItemSnapshot[], discounts: Array<OrderDiscountInput & { amount: string }>, taxes: Array<{ taxCategoryId?: string | null; name: string; rate: string; taxableAmount: string; amount: string }>, serviceChargeTotal = '0.00', roundingAdjustment = '0.00', currency = 'USD'): CalculatedOrderSnapshot {
  const subtotal = items.reduce((sum, item) => addMoney([sum, grossLineSubtotal(item)]), '0.00');
  const discountTotal = discounts.reduce((sum, discount) => addMoney([sum, discount.amount]), '0.00');
  const taxTotal = taxes.reduce((sum, tax) => addMoney([sum, tax.amount]), '0.00');
  const grandTotal = addMoney([subtractMoney(subtotal, discountTotal), taxTotal, serviceChargeTotal, roundingAdjustment]);
  return { items, discounts, taxes, subtotal, discountTotal, taxTotal, serviceChargeTotal, roundingAdjustment, grandTotal, currency };
}

async function recordAudit(dependencies: OrdersUseCaseDependencies, input: Parameters<AuditService['record']>[0], transaction: Transaction): Promise<void> {
  await dependencies.audit.record(input, { transaction });
}

async function reconcileDiscounts(items: ResolvedOrderItemSnapshot[], requestedDiscounts: OrderDiscountInput[] = []): Promise<Array<OrderDiscountInput & { amount: string }>> {
  const subtotal = items.reduce((sum, item) => addMoney([sum, grossLineSubtotal(item)]), '0.00');
  let remaining = subtotal;
  const resolved: Array<OrderDiscountInput & { amount: string }> = [];
  for (const discount of requestedDiscounts) {
    const type = normalizeDiscountType(discount.type);
    const amount = normalizeDiscountAmount(type, discount.value, remaining);
    if (parseMoney(amount) > parseMoney(remaining)) {
      throwValidation('Discount amount cannot exceed the applicable amount.', { discounts: ['Discount amount cannot exceed the applicable amount.'] });
    }
    resolved.push({ ...discount, type, amount });
    remaining = subtractMoney(remaining, amount);
  }
  return resolved;
}

export function createOrdersUseCases(dependencies: OrdersUseCaseDependencies) {
  async function transitionOrderStatus(input: TransitionOrderStatusInput, actor: RequestActorContext, allowCompletedVoid = false) {
    const updatedOrder = await dependencies.sequelize.transaction(async (transaction) => {
      await OrderModel.findByPk(input.orderId, { transaction, lock: transaction.LOCK.UPDATE });
      const current = await dependencies.orders.findById(input.orderId, transaction);
      if (!current) throw new AppError('NOT_FOUND', 'Order not found', 404);
      if (input.toStatus === 'VOIDED' && !allowCompletedVoid) {
        throw new AppError('BUSINESS_RULE_VIOLATION', 'Completed orders must be voided through the authorized cancellation operation.', 400);
      }
      const toStatus: OrderStatus = allowCompletedVoid && input.toStatus === 'CANCELLED' && current.status === 'COMPLETED'
        ? 'VOIDED'
        : input.toStatus;
      if (!canTransitionOrderStatus(current.status, toStatus)) throw new AppError('BUSINESS_RULE_VIOLATION', 'Invalid order status transition.', 400);

      const now = new Date();
      if (toStatus === 'COMPLETED') {
        await dependencies.consumeCompletedOrder?.({ ...current, completedAt: current.completedAt ?? now }, actor, transaction);
      }
      if (toStatus === 'VOIDED' && !dependencies.reverseCompletedOrderConsumption) {
        throw new AppError('BUSINESS_RULE_VIOLATION', 'Inventory reversal is unavailable for completed-order void.', 409);
      }
      const financialDisposition = toStatus === 'VOIDED'
        ? await dependencies.prepareCompletedOrderFinancialDisposition?.(current, input.reason ?? null, actor, transaction) ?? null
        : null;
      const inventoryReversal = toStatus === 'VOIDED'
        ? await dependencies.reverseCompletedOrderConsumption!(current.id, actor, transaction)
        : null;
      const updatedFields: Record<string, unknown> = { status: toStatus, updatedBy: actor.authenticatedUserId ?? current.updatedBy };
      if (toStatus === 'PLACED') updatedFields['placedAt'] = current.placedAt ?? now;
      if (toStatus === 'CONFIRMED') updatedFields['confirmedAt'] = current.confirmedAt ?? now;
      if (toStatus === 'COMPLETED') updatedFields['completedAt'] = current.completedAt ?? now;
      if (toStatus === 'CANCELLED') updatedFields['cancelledAt'] = current.cancelledAt ?? now;
      if (toStatus === 'CANCELLED' && input.reason) updatedFields['cancelReason'] = input.reason;
      if (toStatus === 'VOIDED') {
        updatedFields['voidedAt'] = now;
        updatedFields['voidReason'] = input.reason ?? null;
      }

      const updated = await dependencies.orders.update(current.id, updatedFields as never, transaction);
      if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update order status.', 503);

      const historyMetadata = toStatus === 'VOIDED'
        ? {
            ...(input.metadata ?? {}),
            inventoryReversalId: inventoryReversal?.id ?? null,
            inventoryReversalStatus: inventoryReversal ? 'REVERSED' : 'NOT_APPLICABLE',
            ...(financialDisposition
              ? { financialDisposition: {
                  mode: financialDisposition.mode,
                  pendingRefundAmount: financialDisposition.totals.pendingRefundAmount,
                  processedRefundAmount: financialDisposition.totals.processedRefundAmount,
                } }
              : {}),
          }
        : input.metadata ?? null;
      await dependencies.history.create({ orderId: current.id, fromStatus: current.status, toStatus, changedBy: actor.authenticatedUserId ?? null, reason: input.reason ?? null, metadata: historyMetadata }, transaction);
      await recordAudit(dependencies, {
        organizationId: current.organizationId,
        workspaceId: current.workspaceId,
        restaurantId: current.restaurantId,
        outletId: current.outletId ?? null,
        actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS',
        actorUserId: actor.authenticatedUserId ?? null,
        sessionId: actor.sessionId ?? null,
        requestId: actor.requestId ?? null,
        action: toStatus === 'VOIDED' ? 'ORDER_VOIDED' : 'ORDER_STATUS_CHANGED',
        domain: 'ORDER',
        resourceType: 'ORDER',
        resourceId: current.id,
        beforeState: current,
        afterState: updated,
        scopeType: current.outletId ? 'OUTLET' : 'RESTAURANT',
        scopeId: current.outletId ?? current.restaurantId,
        status: 'SUCCESS',
        ipAddress: actor.ipAddress ?? null,
        userAgent: actor.userAgent ?? null,
        metadata: {
          fromStatus: current.status,
          toStatus,
          reason: input.reason ?? null,
          ...(toStatus === 'VOIDED'
            ? {
                inventoryReversalId: inventoryReversal?.id ?? null,
                inventoryReversalStatus: inventoryReversal ? 'REVERSED' : 'NOT_APPLICABLE',
                pendingRefundIds: financialDisposition?.payments.flatMap((payment) =>
                  payment.refunds.filter((refund) => refund.status === 'PENDING').map((refund) => refund.id),
                ) ?? [],
                refundProcessingMode: financialDisposition?.mode ?? 'NOT_APPLICABLE',
              }
            : {}),
        },
      }, transaction);
      return {
        order: {
          ...(await dependencies.orders.findById(current.id, transaction) ?? updated),
          ...(financialDisposition ? { financialDisposition } : {}),
        },
        previousStatus: current.status,
        inventoryReversal,
      };
    });
    await dependencies.integrationPublisher?.publish(createDomainEvent({
      eventType: 'ORDER_STATUS_CHANGED', aggregateType: 'Order', aggregateId: updatedOrder.order.id,
      context: integrationContext(updatedOrder.order, actor),
      payload: { orderId: updatedOrder.order.id, orderNumber: updatedOrder.order.orderNumber, previousStatus: updatedOrder.previousStatus, status: updatedOrder.order.status, outletId: updatedOrder.order.outletId ?? null },
    }));
    return updatedOrder.order;
  }

  return {
    listOrders: (query: ListOrdersQuery) => dependencies.orders.list(query),

    getOrder: async (id: string) => {
      const order = await dependencies.orders.findById(id);
      if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
      const financialDisposition = await dependencies.getOrderFinancialDisposition?.(id);
      return financialDisposition ? { ...order, financialDisposition } : order;
    },

    getOrderStatusHistory: async (id: string) => {
      const order = await dependencies.orders.findById(id);
      if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
      return dependencies.history.listByOrder(order.id);
    },

    createOrder: async (input: CreateOrderInput, actor: RequestActorContext) => {
      try {
        return await dependencies.sequelize.transaction(async (transaction) => {
        const existingIdempotency = input.idempotencyKey ? await dependencies.idempotency.findByKey({ restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey }, transaction) : null;
        const requestHash = input.idempotencyKey ? createRequestHash({ ...input, idempotencyKey: undefined }) : null;
        if (existingIdempotency) {
          if (existingIdempotency.requestHash !== requestHash) {
            throw new AppError('RESOURCE_CONFLICT', 'Idempotency key was already used for a different order payload.', 409);
          }
          if (existingIdempotency.orderId) {
            const existing = await dependencies.orders.findById(existingIdempotency.orderId, transaction);
            if (existing) return existing;
          }
        }

        const { restaurantSettings, outletSettings } = await resolveSettings(dependencies, input.restaurantId, input.outletId ?? null, transaction);
        if (!restaurantSettings) throw new AppError('NOT_FOUND', 'Restaurant settings not found', 404);
        if (input.outletId && !outletSettings) throw new AppError('NOT_FOUND', 'Outlet settings not found', 404);

        normalizeOrderType(input.orderType);
        normalizeSource(input.source);
        ensureAllowedOrderTypeEnabled(input.orderType, restaurantSettings, outletSettings ?? undefined);

        if (input.operatorStaffId) {
          const [staff] = await dependencies.sequelize.query('SELECT id FROM staff_profiles WHERE id = :staffId AND restaurant_id = :restaurantId AND employment_status = \'ACTIVE\'', { replacements: { staffId: input.operatorStaffId, restaurantId: input.restaurantId }, transaction });
          if (staff.length === 0) throw new AppError('VALIDATION_ERROR', 'Operator staff does not belong to the selected restaurant or is inactive.', 400);
        }
        const currency = input.currency ?? effectiveCurrency(restaurantSettings, outletSettings ?? null);
        const timezone = effectiveTimezone(restaurantSettings, outletSettings ?? null);
        const orderNumberConfig = effectiveOrderNumberConfig(restaurantSettings, outletSettings ?? null);
        const periodKey = orderPeriodKey(orderNumberConfig.resetFrequency, timezone);
        const nextNumber = await dependencies.counters.allocateNextNumber({
          restaurantId: input.restaurantId,
          outletId: input.outletId ?? null,
          resetFrequency: orderNumberConfig.resetFrequency,
          periodKey,
          prefix: orderNumberConfig.prefix,
          startingNumber: orderNumberConfig.startingNumber,
        }, transaction);
        const orderNumber = `${orderNumberConfig.prefix}${nextNumber}`;

        const resolvedItems: ResolvedOrderItemSnapshot[] = [];
        for (const item of input.items) {
          resolvedItems.push(await validateItemAndBuildLine(dependencies, item, input.restaurantId, input.outletId ?? null, transaction, actor.systemActor?.type === 'AGGREGATOR'));
        }

        const discounts = await reconcileDiscounts(resolvedItems, input.discounts ?? []);
        const taxCategoryLookup = new Map<string, { id: string; name: string; rate: string }>();
        for (const item of resolvedItems) {
          const menuItem = await dependencies.catalog.findMenuItem(item.menuItemId!, transaction);
          const taxCategoryId = (menuItem as any)?.taxCategoryId as string | null | undefined;
          if (taxCategoryId && !taxCategoryLookup.has(taxCategoryId)) {
            const taxCategory = await dependencies.catalog.findTaxCategory(taxCategoryId, transaction);
            if (taxCategory) {
              taxCategoryLookup.set(taxCategoryId, { id: taxCategory.id, name: taxCategory.name, rate: String(taxCategory.rate) });
            }
          }
          (item as any).taxCategoryId = taxCategoryId ?? null;
        }

        const taxes = buildTaxLines(resolvedItems, restaurantSettings.taxConfiguration ?? null, taxCategoryLookup);
        const itemDiscounts = allocateMoney(discounts.reduce((sum, discount) => addMoney([sum, discount.amount]), '0.00'), resolvedItems.map((item) => grossLineSubtotal(item)));
        const taxAllocations = allocateMoney(taxes.reduce((sum, tax) => addMoney([sum, tax.amount]), '0.00'), resolvedItems.map((item, index) => subtractMoney(grossLineSubtotal(item), itemDiscounts[index] ?? '0.00')));
        resolvedItems.forEach((item, index) => {
          item.discountAmount = itemDiscounts[index] ?? '0.00';
          item.taxAmount = taxAllocations[index] ?? '0.00';
          item.lineTotal = addMoney([subtractMoney(grossLineSubtotal(item), item.discountAmount), item.taxAmount]);
        });

        const snapshot = calculateSnapshot(resolvedItems, discounts, taxes, '0.00', '0.00', currency);
        const createdBy = actor.systemActor?.integrationId ?? actor.authenticatedUserId ?? input.organizationId;
        const baseOrder = await dependencies.orders.create({
          ...input,
          currency,
          orderNumber,
          subtotal: snapshot.subtotal,
          discountTotal: snapshot.discountTotal,
          taxTotal: snapshot.taxTotal,
          serviceChargeTotal: snapshot.serviceChargeTotal,
          roundingAdjustment: snapshot.roundingAdjustment,
          grandTotal: snapshot.grandTotal,
          status: 'DRAFT',
          createdBy,
          updatedBy: createdBy,
          operatorStaffId: input.operatorStaffId ?? null,
        }, transaction);

        const order = await dependencies.orders.findById(baseOrder.id, transaction);
        if (!order) throw new AppError('DATABASE_ERROR', 'Unable to load created order.', 503);

        for (const resolved of resolvedItems) {
          const itemRecords = await dependencies.items.createMany([{
            orderId: order.id,
            menuItemId: resolved.menuItemId,
            variantId: resolved.variantId,
            variantName: resolved.variantName,
            variantSku: resolved.variantSku,
            quantity: resolved.quantity,
            notes: resolved.notes ?? null,
            displayOrder: resolved.displayOrder ?? 0,
            sku: resolved.sku,
            name: resolved.name,
            description: resolved.description ?? null,
            unitPrice: resolved.unitPrice,
            lineSubtotal: resolved.lineSubtotal,
            discountAmount: resolved.discountAmount,
            taxAmount: resolved.taxAmount,
            lineTotal: resolved.lineTotal,
          } as never], transaction);

          const createdItem = itemRecords[0];
          if (resolved.modifiers.length > 0) {
            await dependencies.itemModifiers.createMany(resolved.modifiers.map((modifier) => ({
              orderItemId: createdItem.id,
              modifierId: modifier.modifierId,
              name: modifier.name,
              priceAdjustment: modifier.priceAdjustment,
              quantity: modifier.quantity,
              totalAdjustment: modifier.totalAdjustment,
            })), transaction);
          }
        }

        if (discounts.length > 0) {
          await dependencies.discounts.createMany(discounts.map((discount) => ({ orderId: order.id, ...discount })), transaction);
        }
        if (taxes.length > 0) {
          await dependencies.taxes.createMany(taxes.map((tax) => ({ orderId: order.id, ...tax })), transaction);
        }
        if (input.payments && input.payments.length > 0) {
          await dependencies.payments.createMany(input.payments.map((payment) => ({ orderId: order.id, ...payment })), transaction);
        }

        await dependencies.history.create({
          orderId: order.id,
          fromStatus: null,
          toStatus: 'DRAFT',
          changedBy: createdBy,
          reason: null,
          metadata: {
            source: input.source,
            orderType: input.orderType,
            ...(actor.systemActor ? {
              sourceIntegration: {
                type: actor.systemActor.type,
                integrationId: actor.systemActor.integrationId,
                provider: actor.systemActor.provider,
                externalEventId: actor.systemActor.externalEventId,
              },
            } : {}),
          },
        }, transaction);

        if (input.idempotencyKey) {
          const idempotency = existingIdempotency ?? await dependencies.idempotency.create({ restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey, requestHash: requestHash ?? createRequestHash(input) }, transaction);
          await dependencies.idempotency.linkOrder({ restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey, orderId: order.id }, transaction);
        }

        await recordAudit(dependencies, {
          organizationId: input.organizationId,
          workspaceId: input.workspaceId,
          restaurantId: input.restaurantId,
          outletId: input.outletId ?? null,
          actorType: actor.systemActor ? 'SYSTEM' : actor.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: actor.authenticatedUserId ?? null,
          sessionId: actor.sessionId ?? null,
          requestId: actor.requestId ?? null,
          action: 'ORDER_CREATED' as any,
          domain: 'ORDER' as any,
          resourceType: 'ORDER',
          resourceId: order.id,
          scopeType: input.outletId ? 'OUTLET' : 'RESTAURANT',
          scopeId: input.outletId ?? input.restaurantId,
          status: 'SUCCESS',
          ipAddress: actor.ipAddress ?? null,
          userAgent: actor.userAgent ?? null,
          metadata: {
            orderNumber: order.orderNumber,
            ...(actor.systemActor ? {
              sourceIntegration: {
                type: actor.systemActor.type,
                integrationId: actor.systemActor.integrationId,
                provider: actor.systemActor.provider,
                externalEventId: actor.systemActor.externalEventId,
              },
            } : {}),
          },
          afterState: order,
        }, transaction);

        return dependencies.orders.findById(order.id, transaction) ?? order;
        });
      } catch (error) {
        if (!input.idempotencyKey || !isOrderIdempotencyUniqueViolation(error)) throw error;
        const existing = await dependencies.idempotency.findByKey({
          restaurantId: input.restaurantId,
          outletId: input.outletId ?? null,
          idempotencyKey: input.idempotencyKey,
        });
        if (!existing) throw error;
        const requestHash = createRequestHash({ ...input, idempotencyKey: undefined });
        if (existing.requestHash !== requestHash) {
          throw new AppError('RESOURCE_CONFLICT', 'Idempotency key was already used for a different order payload.', 409);
        }
        if (!existing.orderId) throw error;
        const canonicalOrder = await dependencies.orders.findById(existing.orderId);
        if (!canonicalOrder) throw error;
        return canonicalOrder;
      }
    },

    updateOrder: async (orderId: string, input: UpdateOrderInput, actor: RequestActorContext) => {
      return dependencies.sequelize.transaction(async (transaction) => {
        const current = await dependencies.orders.findById(orderId, transaction);
        if (!current) throw new AppError('NOT_FOUND', 'Order not found', 404);
        if (current.status !== 'DRAFT') throw new AppError('BUSINESS_RULE_VIOLATION', 'Only draft orders can be updated.', 400);

        const orderType = input.orderType ? normalizeOrderType(input.orderType) : current.orderType;
        const source = input.source ? normalizeSource(input.source) : current.source;
        const settings = await resolveSettings(dependencies, current.restaurantId, current.outletId ?? null, transaction);
        ensureAllowedOrderTypeEnabled(orderType, settings.restaurantSettings, settings.outletSettings ?? undefined);

        const draftItems = input.items ?? (current.items ?? []).map((item) => ({ menuItemId: item.menuItemId ?? '', variantId: item.variantId ?? null, quantity: item.quantity, notes: item.notes ?? null, displayOrder: item.displayOrder, modifiers: item.modifiers?.map((modifier) => ({ modifierId: modifier.modifierId ?? '', quantity: modifier.quantity })) } as OrderItemInput));
        const resolvedItems: ResolvedOrderItemSnapshot[] = [];
        for (const item of draftItems) {
          if (!item.menuItemId) continue;
          resolvedItems.push(await validateItemAndBuildLine(dependencies, item, current.restaurantId, current.outletId ?? null, transaction));
        }
        const discounts = await reconcileDiscounts(resolvedItems, input.discounts ?? (current.discounts ?? []).map((discount) => ({ name: discount.name, code: discount.code ?? null, type: discount.type, value: discount.value, reason: discount.reason ?? null })));
        const taxCategoryLookup = new Map<string, { id: string; name: string; rate: string }>();
        for (const item of resolvedItems) {
          const menuItem = await dependencies.catalog.findMenuItem(item.menuItemId!, transaction);
          const taxCategoryId = (menuItem as any)?.taxCategoryId as string | null | undefined;
          if (taxCategoryId && !taxCategoryLookup.has(taxCategoryId)) {
            const taxCategory = await dependencies.catalog.findTaxCategory(taxCategoryId, transaction);
            if (taxCategory) taxCategoryLookup.set(taxCategoryId, { id: taxCategory.id, name: taxCategory.name, rate: String(taxCategory.rate) });
          }
          (item as any).taxCategoryId = taxCategoryId ?? null;
        }
        const taxes = buildTaxLines(resolvedItems, settings.restaurantSettings?.taxConfiguration ?? null, taxCategoryLookup);
        const itemDiscounts = allocateMoney(discounts.reduce((sum, discount) => addMoney([sum, discount.amount]), '0.00'), resolvedItems.map((item) => grossLineSubtotal(item)));
        const taxAllocations = allocateMoney(taxes.reduce((sum, tax) => addMoney([sum, tax.amount]), '0.00'), resolvedItems.map((item, index) => subtractMoney(grossLineSubtotal(item), itemDiscounts[index] ?? '0.00')));
        resolvedItems.forEach((item, index) => {
          item.discountAmount = itemDiscounts[index] ?? '0.00';
          item.taxAmount = taxAllocations[index] ?? '0.00';
          item.lineTotal = addMoney([subtractMoney(grossLineSubtotal(item), item.discountAmount), item.taxAmount]);
        });
        const snapshot = calculateSnapshot(resolvedItems, discounts, taxes, current.serviceChargeTotal, current.roundingAdjustment, current.currency);
        const updatedBy = actor.authenticatedUserId ?? current.updatedBy;

        const updated = await dependencies.orders.update(current.id, {
          orderType,
          source,
          currency: snapshot.currency,
          customerId: input.customerId ?? current.customerId ?? null,
          tableId: input.tableId ?? current.tableId ?? null,
          orderingSessionId: input.orderingSessionId ?? current.orderingSessionId ?? null,
          notes: input.notes ?? current.notes ?? null,
          subtotal: snapshot.subtotal,
          discountTotal: snapshot.discountTotal,
          taxTotal: snapshot.taxTotal,
          serviceChargeTotal: snapshot.serviceChargeTotal,
          roundingAdjustment: snapshot.roundingAdjustment,
          grandTotal: snapshot.grandTotal,
          updatedBy,
        }, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to update order.', 503);

        await dependencies.items.replaceForOrder(updated.id, resolvedItems.map((item) => ({
          menuItemId: item.menuItemId,
          variantId: item.variantId,
          variantName: item.variantName,
          variantSku: item.variantSku,
          quantity: item.quantity,
          notes: item.notes,
          displayOrder: item.displayOrder,
          sku: item.sku,
          name: item.name,
          description: item.description,
          unitPrice: item.unitPrice,
          lineSubtotal: item.lineSubtotal,
          discountAmount: item.discountAmount,
          taxAmount: item.taxAmount,
          lineTotal: item.lineTotal,
        })), transaction);
        const savedItems = await dependencies.items.listByOrder(updated.id, transaction);
        for (const [index, resolved] of resolvedItems.entries()) {
          const savedItem = savedItems[index];
          await dependencies.itemModifiers.replaceForOrderItem(savedItem.id, resolved.modifiers.map((modifier) => ({ modifierId: modifier.modifierId, name: modifier.name, priceAdjustment: modifier.priceAdjustment, quantity: modifier.quantity, totalAdjustment: modifier.totalAdjustment })), transaction);
        }
        await dependencies.discounts.replaceForOrder(updated.id, discounts, transaction);
        await dependencies.taxes.replaceForOrder(updated.id, taxes, transaction);
        if (input.payments) {
          await dependencies.payments.replaceForOrder(updated.id, input.payments, transaction);
        }

        await dependencies.history.create({ orderId: updated.id, fromStatus: current.status, toStatus: current.status, changedBy: updatedBy, reason: 'ORDER_UPDATED', metadata: { updatedFields: Object.keys(input) } }, transaction);
        await recordAudit(dependencies, {
          organizationId: current.organizationId,
          workspaceId: current.workspaceId,
          restaurantId: current.restaurantId,
          outletId: current.outletId ?? null,
          actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: actor.authenticatedUserId ?? null,
          sessionId: actor.sessionId ?? null,
          requestId: actor.requestId ?? null,
          action: (input.items ? 'ORDER_ITEM_CHANGED' : input.discounts ? 'ORDER_DISCOUNT_CHANGED' : 'ORDER_UPDATED') as any,
          domain: 'ORDER' as any,
          resourceType: 'ORDER',
          resourceId: updated.id,
          beforeState: current,
          afterState: updated,
          scopeType: current.outletId ? 'OUTLET' : 'RESTAURANT',
          scopeId: current.outletId ?? current.restaurantId,
          status: 'SUCCESS',
          ipAddress: actor.ipAddress ?? null,
          userAgent: actor.userAgent ?? null,
        }, transaction);
        return dependencies.orders.findById(updated.id, transaction) ?? updated;
      });
    },

    transitionOrderStatus: async (input: TransitionOrderStatusInput, actor: RequestActorContext) => {
      return transitionOrderStatus(input, actor);
    },

    placeOrder: async (orderId: string, actor: RequestActorContext) => {
      const current = await dependencies.orders.findById(orderId);
      if (!current) throw new AppError('NOT_FOUND', 'Order not found', 404);
      if (current.status !== 'DRAFT') throw new AppError('BUSINESS_RULE_VIOLATION', 'Only draft orders can be placed.', 400);

      const validatedItems: ResolvedOrderItemSnapshot[] = [];
      for (const item of current.items ?? []) {
        if (!item.menuItemId) {
          throwValidation('Draft order item is missing a menu item reference.', { items: ['Draft order item is missing a menu item reference.'] });
        }
        const validated = await validateItemAndBuildLine(dependencies, {
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          notes: item.notes ?? null,
          displayOrder: item.displayOrder,
          modifiers: (item.modifiers ?? []).map((modifier) => ({ modifierId: modifier.modifierId ?? '', quantity: modifier.quantity })),
        }, current.restaurantId, current.outletId ?? null);

        if (validated.unitPrice !== item.unitPrice || validated.sku !== item.sku || validated.name !== item.name) {
          throwValidation('Draft order item pricing is stale and must be updated before placement.', { items: ['Draft order item pricing is stale and must be updated before placement.'] });
        }

        const validatedModifiers = validated.modifiers;
        const currentModifiers = item.modifiers ?? [];
        if (validatedModifiers.length !== currentModifiers.length) {
          throwValidation('Draft order modifiers are stale and must be updated before placement.', { modifiers: ['Draft order modifiers are stale and must be updated before placement.'] });
        }
        for (const [index, modifier] of validatedModifiers.entries()) {
          const currentModifier = currentModifiers[index];
          if (
            currentModifier?.modifierId !== modifier.modifierId
            || String(currentModifier?.name ?? '') !== modifier.name
            || String(currentModifier?.priceAdjustment ?? '') !== modifier.priceAdjustment
            || Number(currentModifier?.quantity ?? 0) !== modifier.quantity
            || String(currentModifier?.totalAdjustment ?? '') !== modifier.totalAdjustment
          ) {
            throwValidation('Draft order modifier pricing is stale and must be updated before placement.', { modifiers: ['Draft order modifier pricing is stale and must be updated before placement.'] });
          }
        }

        validatedItems.push(validated);
      }

      const recalculated = calculateSnapshot(validatedItems, current.discounts ?? [], current.taxes ?? [], current.serviceChargeTotal, current.roundingAdjustment, current.currency);
      if (
        recalculated.subtotal !== current.subtotal
        || recalculated.discountTotal !== current.discountTotal
        || recalculated.taxTotal !== current.taxTotal
        || recalculated.serviceChargeTotal !== current.serviceChargeTotal
        || recalculated.roundingAdjustment !== current.roundingAdjustment
        || recalculated.grandTotal !== current.grandTotal
      ) {
        throwValidation('Draft order totals are stale and must be updated before placement.', { order: ['Draft order totals are stale and must be updated before placement.'] });
      }

      const placedOrder = await dependencies.sequelize.transaction(async (transaction) => {
        const updated = await dependencies.orders.update(current.id, { status: 'PLACED', placedAt: current.placedAt ?? new Date(), updatedBy: actor.authenticatedUserId ?? current.updatedBy }, transaction);
        if (!updated) throw new AppError('DATABASE_ERROR', 'Unable to place order.', 503);
        await dependencies.history.create({ orderId: current.id, fromStatus: 'DRAFT', toStatus: 'PLACED', changedBy: actor.authenticatedUserId ?? null, reason: null, metadata: null }, transaction);
        await recordAudit(dependencies, {
          organizationId: current.organizationId,
          workspaceId: current.workspaceId,
          restaurantId: current.restaurantId,
          outletId: current.outletId ?? null,
          actorType: actor.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: actor.authenticatedUserId ?? null,
          sessionId: actor.sessionId ?? null,
          requestId: actor.requestId ?? null,
          action: 'ORDER_PLACED' as any,
          domain: 'ORDER' as any,
          resourceType: 'ORDER',
          resourceId: current.id,
          beforeState: current,
          afterState: updated,
          scopeType: current.outletId ? 'OUTLET' : 'RESTAURANT',
          scopeId: current.outletId ?? current.restaurantId,
          status: 'SUCCESS',
          ipAddress: actor.ipAddress ?? null,
          userAgent: actor.userAgent ?? null,
        }, transaction);
        return await dependencies.orders.findById(current.id, transaction) ?? updated;
      });
      await dependencies.integrationPublisher?.publish(createDomainEvent({
        eventType: 'ORDER_PLACED', aggregateType: 'Order', aggregateId: placedOrder.id,
        context: integrationContext(placedOrder, actor),
        payload: { orderId: placedOrder.id, orderNumber: placedOrder.orderNumber, status: 'PLACED', outletId: placedOrder.outletId ?? null, customerId: placedOrder.customerId ?? null },
      }));
      return placedOrder;
    },

    confirmOrder: async (orderId: string, actor: RequestActorContext) => {
      return transitionOrderStatus({ orderId, toStatus: 'CONFIRMED' }, actor);
    },

    cancelOrder: async (orderId: string, reason: string | null, actor: RequestActorContext) => {
      return transitionOrderStatus({ orderId, toStatus: 'CANCELLED', reason }, actor, true);
    },
  };
}
