import { Op, QueryTypes, Sequelize, Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { MenuItemAvailability, MenuItemModifierGroup, MenuItemPrice, Modifier, ModifierGroup, TaxCategory } from '../../catalog/domain/entities';
import { MenuItemAvailabilityModel, MenuItemModifierGroupModel, MenuItemModel, MenuItemPriceModel, MenuItemVariantModel, ModifierGroupModel, ModifierModel, RestaurantCatalogPricingModel, TaxCategoryModel } from '../../catalog/infrastructure/models';
import { Outlet, Restaurant } from '../../tenancy/domain/entities';
import { OutletModel, RestaurantModel } from '../../tenancy/infrastructure/models';
import { OutletSettings, RestaurantSettings } from '../../restaurant-admin/domain/entities';
import { OutletSettingsModel, RestaurantSettingsModel } from '../../restaurant-admin/infrastructure/models';
import { Order, OrderDiscount, OrderDiscountInput, OrderItem, OrderItemInput, OrderItemModifier, OrderPayment, OrderPaymentInput, OrderStatusHistory, OrderTax, ListOrdersQuery, OrderStatus, UpdateOrderInput, CreateOrderInput, UUID } from '../domain/entities';
import { OrderCatalogRepository, OrderDiscountRepository, OrderIdempotencyRepository, OrderItemModifierRepository, OrderItemRepository, OrderNumberCounterRepository, OrderPaymentRepository, OrderRepository, OrderScopeLookupRepository, OrderSettingsRepository, OrderStatusHistoryRepository, OrderTaxRepository } from '../domain/repositories';
import { mapOrder, mapOrderDiscount, mapOrderItem, mapOrderItemModifier, mapOrderPayment, mapOrderStatusHistory, mapOrderTax } from './mappers';
import { OrderDiscountModel, OrderIdempotencyKeyModel, OrderItemModel, OrderItemModifierModel, OrderModel, OrderNumberCounterModel, OrderPaymentModel, OrderStatusHistoryModel, OrderTaxModel } from './models';

function buildPagination(page = 1, pageSize = 20, total = 0) {
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  const safePage = Math.max(1, page);
  return { page: safePage, pageSize: safePageSize, total, totalPages: Math.max(1, Math.ceil(total / safePageSize)) };
}

function mapConflict(error: unknown): never {
  if (error instanceof Error && /unique/i.test(error.message)) {
    throw new AppError('RESOURCE_CONFLICT', 'A conflicting order record already exists.', 409, {}, error);
  }
  throw error;
}

function resolveSortField(sortBy: string | undefined, allowed: string[], fallback: string): string {
  return sortBy && allowed.includes(sortBy) ? sortBy : fallback;
}

function buildWhere(query: ListOrdersQuery): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (query.restaurantId) where.restaurantId = query.restaurantId;
  if (query.outletId) where.outletId = query.outletId;
  if (query.status) where.status = query.status;
  if (query.orderType) where.orderType = query.orderType;
  if (query.source) where.source = query.source;
  if (query.customerId) where.customerId = query.customerId;
  if (query.orderNumber) where.orderNumber = query.orderNumber;
  if (query.fromDate || query.toDate) {
    where.createdAt = {} as Record<symbol, Date>;
    if (query.fromDate) (where.createdAt as Record<symbol, Date>)[Op.gte] = new Date(query.fromDate);
    if (query.toDate) (where.createdAt as Record<symbol, Date>)[Op.lte] = new Date(query.toDate);
  }
  if (query.search) {
    where.orderNumber = { [Op.iLike]: `%${query.search}%` };
  }
  return where;
}

async function includeOrderRelations(model: OrderModel | null): Promise<Order | null> {
  return model ? mapOrder(model) : null;
}

export class SequelizeOrderRepository implements OrderRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<Order | null> {
    const model = await OrderModel.findByPk(id, {
      transaction: transaction ?? undefined,
      include: [
        { model: OrderItemModel, as: 'items', include: [{ model: OrderItemModifierModel, as: 'modifiers' }] },
        { model: OrderDiscountModel, as: 'discounts' },
        { model: OrderTaxModel, as: 'taxes' },
        { model: OrderPaymentModel, as: 'payments' },
        { model: OrderStatusHistoryModel, as: 'statusHistory', separate: true, order: [['createdAt', 'ASC']] },
      ],
      order: [[{ model: OrderItemModel, as: 'items' }, 'displayOrder', 'ASC']],
    });
    return includeOrderRelations(model);
  }

  async findByOrderNumber(restaurantId: UUID, orderNumber: string, transaction?: Transaction | null): Promise<Order | null> {
    const model = await OrderModel.findOne({ where: { restaurantId, orderNumber }, transaction: transaction ?? undefined });
    return model ? mapOrder(model) : null;
  }

  async list(query: ListOrdersQuery): Promise<{ data: Order[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { rows, count } = await OrderModel.findAndCountAll({
      where: buildWhere(query),
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [[resolveSortField(query.sortBy, ['createdAt', 'updatedAt', 'orderNumber', 'status', 'orderType', 'source'], 'createdAt'), query.sortOrder ?? 'desc'], ['id', 'ASC']],
    });
    return { data: rows.map(mapOrder), pagination: buildPagination(page, pageSize, count) };
  }

  async create(input: CreateOrderInput & { orderNumber: string; subtotal: string; discountTotal: string; taxTotal: string; serviceChargeTotal: string; roundingAdjustment: string; grandTotal: string; status: OrderStatus; createdBy: UUID; updatedBy: UUID }, transaction: Transaction): Promise<Order> {
    try {
      const model = await OrderModel.create({
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
        restaurantId: input.restaurantId,
        outletId: input.outletId ?? null,
        orderNumber: input.orderNumber,
        orderType: input.orderType,
        status: input.status,
        customerId: input.customerId ?? null,
        tableId: input.tableId ?? null,
        orderingSessionId: input.orderingSessionId ?? null,
        operatorStaffId: input.operatorStaffId ?? null,
        source: input.source,
        currency: input.currency ?? 'USD',
        subtotal: input.subtotal,
        discountTotal: input.discountTotal,
        taxTotal: input.taxTotal,
        serviceChargeTotal: input.serviceChargeTotal,
        roundingAdjustment: input.roundingAdjustment,
        grandTotal: input.grandTotal,
        notes: input.notes ?? null,
        placedAt: null,
        confirmedAt: null,
        completedAt: null,
        cancelledAt: null,
        cancelReason: null,
        createdBy: input.createdBy,
        updatedBy: input.updatedBy,
      } as never, { transaction });
      return mapOrder(model);
    } catch (error) {
      mapConflict(error);
    }
  }

  async update(id: UUID, input: UpdateOrderInput & Partial<{ subtotal: string; discountTotal: string; taxTotal: string; serviceChargeTotal: string; roundingAdjustment: string; grandTotal: string; status: OrderStatus; placedAt?: Date | null; confirmedAt?: Date | null; completedAt?: Date | null; cancelledAt?: Date | null; cancelReason?: string | null; voidedAt?: Date | null; voidReason?: string | null; updatedBy: UUID; }>, transaction: Transaction): Promise<Order | null> {
    const model = await OrderModel.findByPk(id, { transaction });
    if (!model) return null;
    try {
      await model.update({ ...input } as never, { transaction });
      return mapOrder(model);
    } catch (error) {
      mapConflict(error);
    }
  }
}

export class SequelizeOrderItemRepository implements OrderItemRepository {
  async createMany(items: Array<OrderItemInput & { orderId: UUID; unitPrice: string; lineSubtotal: string; discountAmount: string; taxAmount: string; lineTotal: string }>, transaction: Transaction): Promise<OrderItem[]> {
    const created = await OrderItemModel.bulkCreate(items.map((item) => ({
      orderId: item.orderId,
      menuItemId: item.menuItemId,
      variantId: item.variantId ?? null,
      variantName: (item as any).variantName ?? null,
      variantSku: (item as any).variantSku ?? null,
      sku: (item as any).sku,
      name: (item as any).name,
      description: (item as any).description ?? null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineSubtotal: item.lineSubtotal,
      discountAmount: item.discountAmount,
      taxAmount: item.taxAmount,
      lineTotal: item.lineTotal,
      notes: item.notes ?? null,
      displayOrder: item.displayOrder ?? 0,
    } as never)), { transaction });
    return created.map(mapOrderItem);
  }

  async replaceForOrder(orderId: UUID, items: Array<OrderItemInput & { unitPrice: string; lineSubtotal: string; discountAmount: string; taxAmount: string; lineTotal: string }>, transaction: Transaction): Promise<OrderItem[]> {
    const existingItems = await OrderItemModel.findAll({ where: { orderId }, transaction });
    const existingItemIds = existingItems.map((item) => item.id);
    if (existingItemIds.length > 0) {
      await OrderItemModifierModel.destroy({ where: { orderItemId: { [Op.in]: existingItemIds } }, transaction });
    }
    await OrderItemModel.destroy({ where: { orderId }, transaction });
    return this.createMany(items.map((item) => ({ ...item, orderId } as never)), transaction);
  }

  async listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderItem[]> {
    const rows = await OrderItemModel.findAll({ where: { orderId }, include: [{ model: OrderItemModifierModel, as: 'modifiers' }], order: [['displayOrder', 'ASC']], transaction: transaction ?? undefined });
    return rows.map(mapOrderItem);
  }
}

export class SequelizeOrderItemModifierRepository implements OrderItemModifierRepository {
  async createMany(items: Array<{ orderItemId: UUID; modifierId: UUID | null; name: string; priceAdjustment: string; quantity: number; totalAdjustment: string }>, transaction: Transaction): Promise<OrderItemModifier[]> {
    const created = await OrderItemModifierModel.bulkCreate(items.map((item) => ({ ...item } as never)), { transaction });
    return created.map(mapOrderItemModifier);
  }

  async replaceForOrderItem(orderItemId: UUID, items: Array<{ modifierId: UUID | null; name: string; priceAdjustment: string; quantity: number; totalAdjustment: string }>, transaction: Transaction): Promise<OrderItemModifier[]> {
    await OrderItemModifierModel.destroy({ where: { orderItemId }, transaction });
    return this.createMany(items.map((item) => ({ orderItemId, ...item })), transaction);
  }

  async listByOrderItem(orderItemId: UUID, transaction?: Transaction | null): Promise<OrderItemModifier[]> {
    const rows = await OrderItemModifierModel.findAll({ where: { orderItemId }, transaction: transaction ?? undefined });
    return rows.map(mapOrderItemModifier);
  }
}

export class SequelizeOrderDiscountRepository implements OrderDiscountRepository {
  async createMany(items: Array<{ orderId: UUID } & OrderDiscountInput & { amount: string }>, transaction: Transaction): Promise<OrderDiscount[]> {
    const created = await OrderDiscountModel.bulkCreate(items.map((item) => ({ ...item, code: item.code ?? null, reason: item.reason ?? null } as never)), { transaction });
    return created.map(mapOrderDiscount);
  }

  async replaceForOrder(orderId: UUID, items: Array<OrderDiscountInput & { amount: string }>, transaction: Transaction): Promise<OrderDiscount[]> {
    await OrderDiscountModel.destroy({ where: { orderId }, transaction });
    return this.createMany(items.map((item) => ({ orderId, ...item })), transaction);
  }

  async listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderDiscount[]> {
    const rows = await OrderDiscountModel.findAll({ where: { orderId }, transaction: transaction ?? undefined });
    return rows.map(mapOrderDiscount);
  }
}

export class SequelizeOrderTaxRepository implements OrderTaxRepository {
  async createMany(items: Array<{ orderId: UUID; taxCategoryId?: UUID | null; name: string; rate: string; taxableAmount: string; amount: string }>, transaction: Transaction): Promise<OrderTax[]> {
    const created = await OrderTaxModel.bulkCreate(items.map((item) => ({ ...item, taxCategoryId: item.taxCategoryId ?? null } as never)), { transaction });
    return created.map(mapOrderTax);
  }

  async replaceForOrder(orderId: UUID, items: Array<{ taxCategoryId?: UUID | null; name: string; rate: string; taxableAmount: string; amount: string }>, transaction: Transaction): Promise<OrderTax[]> {
    await OrderTaxModel.destroy({ where: { orderId }, transaction });
    return this.createMany(items.map((item) => ({ orderId, ...item })), transaction);
  }

  async listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderTax[]> {
    const rows = await OrderTaxModel.findAll({ where: { orderId }, transaction: transaction ?? undefined });
    return rows.map(mapOrderTax);
  }
}

export class SequelizeOrderPaymentRepository implements OrderPaymentRepository {
  async createMany(items: Array<{ orderId: UUID } & OrderPaymentInput>, transaction: Transaction): Promise<OrderPayment[]> {
    const created = await OrderPaymentModel.bulkCreate(items.map((item) => ({ orderId: item.orderId, paymentMethod: item.paymentMethod, amount: item.amount, status: item.status ?? 'PENDING', reference: item.reference ?? null, paidAt: item.paidAt ?? null } as never)), { transaction });
    return created.map(mapOrderPayment);
  }

  async replaceForOrder(orderId: UUID, items: Array<OrderPaymentInput>, transaction: Transaction): Promise<OrderPayment[]> {
    await OrderPaymentModel.destroy({ where: { orderId }, transaction });
    return this.createMany(items.map((item) => ({ orderId, ...item })), transaction);
  }

  async listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderPayment[]> {
    const rows = await OrderPaymentModel.findAll({ where: { orderId }, transaction: transaction ?? undefined });
    return rows.map(mapOrderPayment);
  }
}

export class SequelizeOrderStatusHistoryRepository implements OrderStatusHistoryRepository {
  async create(input: Omit<OrderStatusHistory, 'id' | 'createdAt' | 'updatedAt'>, transaction: Transaction): Promise<OrderStatusHistory> {
    const created = await OrderStatusHistoryModel.create({
      orderId: input.orderId,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus,
      changedBy: input.changedBy ?? null,
      reason: input.reason ?? null,
      metadata: input.metadata ?? null,
    } as never, { transaction });
    return mapOrderStatusHistory(created);
  }

  async listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderStatusHistory[]> {
    const rows = await OrderStatusHistoryModel.findAll({ where: { orderId }, order: [['createdAt', 'ASC']], transaction: transaction ?? undefined });
    return rows.map(mapOrderStatusHistory);
  }
}

export class SequelizeOrderNumberCounterRepository implements OrderNumberCounterRepository {
  async allocateNextNumber(input: { restaurantId: UUID; outletId?: UUID | null; resetFrequency: string; periodKey: string; prefix: string; startingNumber: number }, transaction: Transaction): Promise<number> {
    const result = await OrderNumberCounterModel.sequelize!.query(
      `INSERT INTO order_number_counters (restaurant_id, outlet_id, reset_frequency, period_key, prefix, starting_number, current_number, "createdAt", "updatedAt")
       VALUES (:restaurantId, :outletId, :resetFrequency, :periodKey, :prefix, :startingNumber, :startingNumber, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (restaurant_id, outlet_id, reset_frequency, period_key)
      DO UPDATE SET current_number = order_number_counters.current_number + 1, prefix = EXCLUDED.prefix, starting_number = EXCLUDED.starting_number, "updatedAt" = CURRENT_TIMESTAMP
       RETURNING current_number;`,
      {
        replacements: {
          restaurantId: input.restaurantId,
          outletId: input.outletId ?? null,
          resetFrequency: input.resetFrequency,
          periodKey: input.periodKey,
          prefix: input.prefix,
          startingNumber: input.startingNumber,
        },
        transaction,
        type: QueryTypes.SELECT,
      },
    ) as Array<{ current_number: number }>;
    return Number(result[0]?.current_number ?? input.startingNumber);
  }
}

export class SequelizeOrderIdempotencyRepository implements OrderIdempotencyRepository {
  async findByKey(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string }, transaction?: Transaction | null): Promise<{ id: UUID; orderId: UUID | null; requestHash: string } | null> {
    const model = await OrderIdempotencyKeyModel.findOne({ where: { restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey }, transaction: transaction ?? undefined });
    return model ? { id: model.id, orderId: model.orderId, requestHash: model.requestHash } : null;
  }

  async create(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; requestHash: string }, transaction: Transaction): Promise<{ id: UUID; orderId: UUID | null; requestHash: string }> {
    try {
      const model = await OrderIdempotencyKeyModel.create({ restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey, requestHash: input.requestHash, orderId: null } as never, { transaction });
      return { id: model.id, orderId: model.orderId, requestHash: model.requestHash };
    } catch (error) {
      mapConflict(error);
    }
  }

  async linkOrder(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; orderId: UUID }, transaction: Transaction): Promise<void> {
    await OrderIdempotencyKeyModel.update({ orderId: input.orderId }, { where: { restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey }, transaction });
  }
}

export class SequelizeOrderCatalogRepository implements OrderCatalogRepository {
  async findMenuItem(menuItemId: UUID, transaction?: Transaction | null): Promise<any | null> {
    const model = await MenuItemModel.findByPk(menuItemId, { transaction: transaction ?? undefined });
    return model ? model.toJSON() as any : null;
  }

  async findMenuItemPrice(input: { menuItemId: UUID; variantId?: UUID | null; restaurantId: UUID; outletId?: UUID | null; pricingModeOverride?: 'COMMON_WITH_OVERRIDES' | 'INDEPENDENT_OUTLET' }, transaction?: Transaction | null): Promise<MenuItemPrice | null> {
    const pricingMode = input.pricingModeOverride ?? await this.findPricingMode(input.restaurantId, transaction);
    if (pricingMode === 'INDEPENDENT_OUTLET' && !input.outletId) return null;
    const where = {
      menuItemId: input.menuItemId,
      variantId: input.variantId ?? null,
      ...(input.outletId
        ? pricingMode === 'COMMON_WITH_OVERRIDES'
          ? { [Op.or]: [{ outletId: input.outletId }, { outletId: null }] }
          : { outletId: input.outletId }
        : { outletId: null }),
    };
    const rows = await MenuItemPriceModel.findAll({ where, order: [[Sequelize.literal('CASE WHEN outlet_id IS NOT NULL THEN 0 ELSE 1 END'), 'ASC'], ['isDefault', 'DESC'], ['createdAt', 'DESC']], transaction: transaction ?? undefined });
    const active = rows.find((row) => row.status === 'ACTIVE' && (!row.effectiveFrom || row.effectiveFrom.getTime() <= Date.now()) && (!row.effectiveTo || row.effectiveTo.getTime() >= Date.now()));
    return active ? active.toJSON() as any : null;
  }

  async findMenuItemVariant(input: { menuItemId: UUID; variantId: UUID }, transaction?: Transaction | null): Promise<any | null> {
    const model = await MenuItemVariantModel.findOne({
      where: { id: input.variantId, menuItemId: input.menuItemId, status: 'ACTIVE' },
      transaction: transaction ?? undefined,
    });
    return model ? model.toJSON() : null;
  }

  async findActiveVariants(menuItemId: UUID, transaction?: Transaction | null): Promise<any[]> {
    const models = await MenuItemVariantModel.findAll({ where: { menuItemId, status: 'ACTIVE' }, transaction: transaction ?? undefined });
    return models.map((model) => model.toJSON());
  }

  async findPricingMode(restaurantId: UUID, transaction?: Transaction | null): Promise<'COMMON_WITH_OVERRIDES' | 'INDEPENDENT_OUTLET'> {
    const model = await RestaurantCatalogPricingModel.findByPk(restaurantId, { transaction: transaction ?? undefined });
    return model?.pricingMode ?? 'COMMON_WITH_OVERRIDES';
  }

  async findAvailability(input: { menuItemId: UUID; outletId?: UUID | null }, transaction?: Transaction | null): Promise<MenuItemAvailability | null> {
    const now = new Date();
    const model = await MenuItemAvailabilityModel.findOne({
      where: {
        menuItemId: input.menuItemId,
        outletId: input.outletId ?? null,
        [Op.and]: [
          { [Op.or]: [{ availableFrom: null }, { availableFrom: { [Op.lte]: now } }] },
          { [Op.or]: [{ availableTo: null }, { availableTo: { [Op.gte]: now } }] },
        ],
      },
      transaction: transaction ?? undefined,
    });
    return model ? model.toJSON() as any : null;
  }

  async findAttachedModifierGroups(menuItemId: UUID, transaction?: Transaction | null): Promise<MenuItemModifierGroup[]> {
    const rows = await MenuItemModifierGroupModel.findAll({ where: { menuItemId }, transaction: transaction ?? undefined });
    return rows.map((row) => row.toJSON() as any);
  }

  async findModifierGroup(modifierGroupId: UUID, transaction?: Transaction | null): Promise<ModifierGroup | null> {
    const model = await ModifierGroupModel.findByPk(modifierGroupId, { transaction: transaction ?? undefined });
    return model ? model.toJSON() as any : null;
  }

  async findModifier(modifierId: UUID, transaction?: Transaction | null): Promise<Modifier | null> {
    const model = await ModifierModel.findByPk(modifierId, { transaction: transaction ?? undefined });
    return model ? model.toJSON() as any : null;
  }

  async findTaxCategory(taxCategoryId: UUID, transaction?: Transaction | null): Promise<TaxCategory | null> {
    const model = await TaxCategoryModel.findByPk(taxCategoryId, { transaction: transaction ?? undefined });
    return model ? model.toJSON() as any : null;
  }
}

export class SequelizeOrderScopeLookupRepository implements OrderScopeLookupRepository {
  async findRestaurantById(id: UUID): Promise<Restaurant | null> {
    const model = await RestaurantModel.findByPk(id);
    return model ? model.toJSON() as any : null;
  }

  async findOutletById(id: UUID): Promise<Outlet | null> {
    const model = await OutletModel.findByPk(id);
    return model ? model.toJSON() as any : null;
  }
}

export class SequelizeOrderSettingsRepository implements OrderSettingsRepository {
  async findRestaurantSettings(restaurantId: UUID, transaction?: Transaction | null): Promise<RestaurantSettings | null> {
    const model = await RestaurantSettingsModel.findOne({ where: { restaurantId }, transaction: transaction ?? undefined });
    return model ? model.toJSON() as any : null;
  }

  async findOutletSettings(outletId: UUID, transaction?: Transaction | null): Promise<OutletSettings | null> {
    const model = await OutletSettingsModel.findOne({ where: { outletId }, transaction: transaction ?? undefined });
    return model ? model.toJSON() as any : null;
  }
}
