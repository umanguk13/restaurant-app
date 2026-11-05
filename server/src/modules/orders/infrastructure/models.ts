import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class OrderModel extends Model<InferAttributes<OrderModel>, InferCreationAttributes<OrderModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string;
  declare restaurantId: string;
  declare outletId: string | null;
  declare orderNumber: string;
  declare orderType: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'PICKUP' | 'ONLINE' | 'QR_ORDER';
  declare status: 'DRAFT' | 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
  declare customerId: string | null;
  declare tableId: string | null;
  declare orderingSessionId: string | null;
  declare source: 'POS' | 'ONLINE' | 'QR' | 'API' | 'IMPORT' | 'ADMIN';
  declare currency: string;
  declare subtotal: string;
  declare discountTotal: string;
  declare taxTotal: string;
  declare serviceChargeTotal: string;
  declare roundingAdjustment: string;
  declare grandTotal: string;
  declare notes: string | null;
  declare placedAt: CreationOptional<Date | null>;
  declare confirmedAt: CreationOptional<Date | null>;
  declare completedAt: CreationOptional<Date | null>;
  declare cancelledAt: CreationOptional<Date | null>;
  declare cancelReason: string | null;
  declare voidedAt: CreationOptional<Date | null>;
  declare voidReason: string | null;
  declare createdBy: string;
  declare updatedBy: string;
  declare operatorStaffId: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare items?: OrderItemModel[];
  declare discounts?: OrderDiscountModel[];
  declare taxes?: OrderTaxModel[];
  declare payments?: OrderPaymentModel[];
  declare statusHistory?: OrderStatusHistoryModel[];
}

export class OrderItemModel extends Model<InferAttributes<OrderItemModel>, InferCreationAttributes<OrderItemModel>> {
  declare id: CreationOptional<string>;
  declare orderId: string;
  declare menuItemId: string | null;
  declare variantId: string | null;
  declare variantName: string | null;
  declare variantSku: string | null;
  declare sku: string;
  declare name: string;
  declare description: string | null;
  declare quantity: number;
  declare unitPrice: string;
  declare lineSubtotal: string;
  declare discountAmount: string;
  declare taxAmount: string;
  declare lineTotal: string;
  declare notes: string | null;
  declare displayOrder: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare modifiers?: OrderItemModifierModel[];
}

export class OrderItemModifierModel extends Model<InferAttributes<OrderItemModifierModel>, InferCreationAttributes<OrderItemModifierModel>> {
  declare id: CreationOptional<string>;
  declare orderItemId: string;
  declare modifierId: string | null;
  declare name: string;
  declare priceAdjustment: string;
  declare quantity: number;
  declare totalAdjustment: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class OrderDiscountModel extends Model<InferAttributes<OrderDiscountModel>, InferCreationAttributes<OrderDiscountModel>> {
  declare id: CreationOptional<string>;
  declare orderId: string;
  declare name: string;
  declare code: string | null;
  declare type: 'PERCENTAGE' | 'FIXED';
  declare value: string;
  declare amount: string;
  declare reason: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class OrderTaxModel extends Model<InferAttributes<OrderTaxModel>, InferCreationAttributes<OrderTaxModel>> {
  declare id: CreationOptional<string>;
  declare orderId: string;
  declare taxCategoryId: string | null;
  declare name: string;
  declare rate: string;
  declare taxableAmount: string;
  declare amount: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class OrderPaymentModel extends Model<InferAttributes<OrderPaymentModel>, InferCreationAttributes<OrderPaymentModel>> {
  declare id: CreationOptional<string>;
  declare orderId: string;
  declare paymentMethod: 'CASH' | 'CARD' | 'UPI' | 'ONLINE' | 'GIFT_CARD' | 'WALLET' | 'OTHER';
  declare amount: string;
  declare status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
  declare reference: string | null;
  declare paidAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class OrderStatusHistoryModel extends Model<InferAttributes<OrderStatusHistoryModel>, InferCreationAttributes<OrderStatusHistoryModel>> {
  declare id: CreationOptional<string>;
  declare orderId: string;
  declare fromStatus: 'DRAFT' | 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED' | null;
  declare toStatus: 'DRAFT' | 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
  declare changedBy: string | null;
  declare reason: string | null;
  declare metadata: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class OrderNumberCounterModel extends Model<InferAttributes<OrderNumberCounterModel>, InferCreationAttributes<OrderNumberCounterModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare outletId: string | null;
  declare resetFrequency: 'NEVER' | 'DAILY' | 'MONTHLY' | 'YEARLY';
  declare periodKey: string;
  declare prefix: string;
  declare startingNumber: number;
  declare currentNumber: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class OrderIdempotencyKeyModel extends Model<InferAttributes<OrderIdempotencyKeyModel>, InferCreationAttributes<OrderIdempotencyKeyModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare outletId: string | null;
  declare idempotencyKey: string;
  declare requestHash: string;
  declare orderId: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initOrdersModels(sequelize: Sequelize): void {
  OrderModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
    orderNumber: { type: DataTypes.STRING(80), allowNull: false, field: 'order_number' },
    orderType: { type: DataTypes.ENUM('DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'), allowNull: false, field: 'order_type' },
    status: { type: DataTypes.ENUM('DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'), allowNull: false },
    customerId: { type: DataTypes.UUID, allowNull: true, field: 'customer_id' },
    tableId: { type: DataTypes.UUID, allowNull: true, field: 'table_id' },
    orderingSessionId: { type: DataTypes.UUID, allowNull: true, field: 'ordering_session_id' },
    source: { type: DataTypes.ENUM('POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN'), allowNull: false },
    currency: { type: DataTypes.STRING(10), allowNull: false },
    subtotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    discountTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'discount_total' },
    taxTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'tax_total' },
    serviceChargeTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'service_charge_total' },
    roundingAdjustment: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'rounding_adjustment' },
    grandTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'grand_total' },
    notes: { type: DataTypes.STRING(1000), allowNull: true },
    placedAt: { type: DataTypes.DATE, allowNull: true, field: 'placed_at' },
    confirmedAt: { type: DataTypes.DATE, allowNull: true, field: 'confirmed_at' },
    completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
    cancelledAt: { type: DataTypes.DATE, allowNull: true, field: 'cancelled_at' },
    cancelReason: { type: DataTypes.STRING(500), allowNull: true, field: 'cancel_reason' },
    voidedAt: { type: DataTypes.DATE, allowNull: true, field: 'voided_at' },
    voidReason: { type: DataTypes.STRING(500), allowNull: true, field: 'void_reason' },
    createdBy: { type: DataTypes.UUID, allowNull: false, field: 'created_by' },
    updatedBy: { type: DataTypes.UUID, allowNull: false, field: 'updated_by' },
    operatorStaffId: { type: DataTypes.UUID, allowNull: true, field: 'operator_staff_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'orders',
    modelName: 'Order',
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'orders_restaurant_id_idx', fields: ['restaurant_id'] },
      { name: 'orders_outlet_id_idx', fields: ['outlet_id'] },
      { name: 'orders_order_number_idx', fields: ['order_number'] },
      { name: 'orders_status_idx', fields: ['status'] },
      { name: 'orders_created_at_idx', fields: ['created_at'] },
    ],
  });

  OrderItemModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    orderId: { type: DataTypes.UUID, allowNull: false, field: 'order_id' },
    menuItemId: { type: DataTypes.UUID, allowNull: true, field: 'menu_item_id' },
    variantId: { type: DataTypes.UUID, allowNull: true, field: 'variant_id' },
    variantName: { type: DataTypes.STRING(160), allowNull: true, field: 'variant_name' },
    variantSku: { type: DataTypes.STRING(120), allowNull: true, field: 'variant_sku' },
    sku: { type: DataTypes.STRING(120), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    unitPrice: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'unit_price' },
    lineSubtotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'line_subtotal' },
    discountAmount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'discount_amount' },
    taxAmount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'tax_amount' },
    lineTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'line_total' },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'order_items',
    modelName: 'OrderItem',
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'order_items_order_id_idx', fields: ['order_id'] },
      { name: 'order_items_menu_item_id_idx', fields: ['menu_item_id'] },
    ],
  });

  OrderItemModifierModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    orderItemId: { type: DataTypes.UUID, allowNull: false, field: 'order_item_id' },
    modifierId: { type: DataTypes.UUID, allowNull: true, field: 'modifier_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    priceAdjustment: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'price_adjustment' },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    totalAdjustment: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'total_adjustment' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'order_item_modifiers',
    modelName: 'OrderItemModifier',
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'order_item_modifiers_order_item_id_idx', fields: ['order_item_id'] },
      { name: 'order_item_modifiers_modifier_id_idx', fields: ['modifier_id'] },
    ],
  });

  OrderDiscountModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    orderId: { type: DataTypes.UUID, allowNull: false, field: 'order_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: true },
    type: { type: DataTypes.ENUM('PERCENTAGE', 'FIXED'), allowNull: false },
    value: { type: DataTypes.DECIMAL(14, 4), allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'order_discounts',
    modelName: 'OrderDiscount',
    timestamps: true,
    paranoid: false,
    indexes: [{ name: 'order_discounts_order_id_idx', fields: ['order_id'] }],
  });

  OrderTaxModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    orderId: { type: DataTypes.UUID, allowNull: false, field: 'order_id' },
    taxCategoryId: { type: DataTypes.UUID, allowNull: true, field: 'tax_category_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    rate: { type: DataTypes.DECIMAL(8, 4), allowNull: false },
    taxableAmount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, field: 'taxable_amount' },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'order_taxes',
    modelName: 'OrderTax',
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'order_taxes_order_id_idx', fields: ['order_id'] },
      { name: 'order_taxes_tax_category_id_idx', fields: ['tax_category_id'] },
    ],
  });

  OrderPaymentModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    orderId: { type: DataTypes.UUID, allowNull: false, field: 'order_id' },
    paymentMethod: { type: DataTypes.ENUM('CASH', 'CARD', 'UPI', 'ONLINE', 'GIFT_CARD', 'WALLET', 'OTHER'), allowNull: false, field: 'payment_method' },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    status: { type: DataTypes.ENUM('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'), allowNull: false },
    reference: { type: DataTypes.STRING(120), allowNull: true },
    paidAt: { type: DataTypes.DATE, allowNull: true, field: 'paid_at' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'order_payments',
    modelName: 'OrderPayment',
    timestamps: true,
    paranoid: false,
    indexes: [{ name: 'order_payments_order_id_idx', fields: ['order_id'] }],
  });

  OrderStatusHistoryModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    orderId: { type: DataTypes.UUID, allowNull: false, field: 'order_id' },
    fromStatus: { type: DataTypes.ENUM('DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'), allowNull: true, field: 'from_status' },
    toStatus: { type: DataTypes.ENUM('DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'), allowNull: false, field: 'to_status' },
    changedBy: { type: DataTypes.UUID, allowNull: true, field: 'changed_by' },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    metadata: { type: DataTypes.JSONB, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'order_status_history',
    modelName: 'OrderStatusHistory',
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'order_status_history_order_id_idx', fields: ['order_id'] },
      { name: 'order_status_history_created_at_idx', fields: ['created_at'] },
    ],
  });

  OrderNumberCounterModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
    resetFrequency: { type: DataTypes.ENUM('NEVER', 'DAILY', 'MONTHLY', 'YEARLY'), allowNull: false, field: 'reset_frequency' },
    periodKey: { type: DataTypes.STRING(20), allowNull: false, field: 'period_key' },
    prefix: { type: DataTypes.STRING(40), allowNull: false },
    startingNumber: { type: DataTypes.INTEGER, allowNull: false, field: 'starting_number' },
    currentNumber: { type: DataTypes.INTEGER, allowNull: false, field: 'current_number' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'order_number_counters',
    modelName: 'OrderNumberCounter',
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'order_number_counters_scope_unique', unique: true, fields: ['restaurant_id', 'outlet_id', 'reset_frequency', 'period_key'] },
    ],
  });

  OrderIdempotencyKeyModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
    idempotencyKey: { type: DataTypes.STRING(120), allowNull: false, field: 'idempotency_key' },
    requestHash: { type: DataTypes.STRING(200), allowNull: false, field: 'request_hash' },
    orderId: { type: DataTypes.UUID, allowNull: true, field: 'order_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'order_idempotency_keys',
    modelName: 'OrderIdempotencyKey',
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'order_idempotency_keys_unique', unique: true, fields: ['restaurant_id', 'outlet_id', 'idempotency_key'] },
    ],
  });

  OrderModel.hasMany(OrderItemModel, { foreignKey: 'orderId', as: 'items', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderModel.hasMany(OrderDiscountModel, { foreignKey: 'orderId', as: 'discounts', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderModel.hasMany(OrderTaxModel, { foreignKey: 'orderId', as: 'taxes', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderModel.hasMany(OrderPaymentModel, { foreignKey: 'orderId', as: 'payments', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderModel.hasMany(OrderStatusHistoryModel, { foreignKey: 'orderId', as: 'statusHistory', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderItemModel.belongsTo(OrderModel, { foreignKey: 'orderId', as: 'order', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderItemModel.hasMany(OrderItemModifierModel, { foreignKey: 'orderItemId', as: 'modifiers', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderItemModifierModel.belongsTo(OrderItemModel, { foreignKey: 'orderItemId', as: 'item', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
}
