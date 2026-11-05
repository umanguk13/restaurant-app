import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class KitchenModel extends Model<InferAttributes<KitchenModel>, InferCreationAttributes<KitchenModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string;
  declare restaurantId: string;
  declare outletId: string;
  declare code: string;
  declare name: string;
  declare description: string | null;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare isDefault: boolean;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare stations?: KitchenStationModel[];
}

export class KitchenStationModel extends Model<InferAttributes<KitchenStationModel>, InferCreationAttributes<KitchenStationModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string;
  declare restaurantId: string;
  declare outletId: string;
  declare kitchenId: string;
  declare code: string;
  declare name: string;
  declare description: string | null;
  declare stationType: 'HOT' | 'COLD' | 'GRILL' | 'FRY' | 'BAR' | 'BAKERY' | 'DESSERT' | 'PACKING' | 'GENERAL';
  declare status: 'ACTIVE' | 'INACTIVE';
  declare displayOrder: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class KotModel extends Model<InferAttributes<KotModel>, InferCreationAttributes<KotModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string;
  declare restaurantId: string;
  declare outletId: string;
  declare orderId: string;
  declare kitchenId: string;
  declare kotNumber: string;
  declare status: 'DRAFT' | 'QUEUED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
  declare priority: 'NORMAL' | 'HIGH' | 'URGENT';
  declare orderType: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'PICKUP' | 'ONLINE' | 'QR_ORDER';
  declare source: 'POS' | 'ONLINE' | 'QR' | 'API' | 'IMPORT' | 'ADMIN';
  declare tableReference: string | null;
  declare customerName: string | null;
  declare notes: string | null;
  declare firedAt: Date | null;
  declare startedAt: Date | null;
  declare readyAt: Date | null;
  declare completedAt: Date | null;
  declare cancelledAt: Date | null;
  declare voidReason: string | null;
  declare reprintCount: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare items?: KotItemModel[];
  declare statusHistory?: KotStatusHistoryModel[];
}

export class KotItemModel extends Model<InferAttributes<KotItemModel>, InferCreationAttributes<KotItemModel>> {
  declare id: CreationOptional<string>;
  declare kotId: string;
  declare orderItemId: string;
  declare menuItemId: string | null;
  declare stationId: string;
  declare itemNameSnapshot: string;
  declare quantity: number;
  declare modifierSnapshot: unknown[];
  declare specialInstructions: string | null;
  declare status: 'QUEUED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
  declare priority: 'NORMAL' | 'HIGH' | 'URGENT';
  declare startedAt: Date | null;
  declare readyAt: Date | null;
  declare completedAt: Date | null;
  declare cancelledAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class KotStatusHistoryModel extends Model<InferAttributes<KotStatusHistoryModel>, InferCreationAttributes<KotStatusHistoryModel>> {
  declare id: CreationOptional<string>;
  declare kotId: string;
  declare fromStatus: string | null;
  declare toStatus: string;
  declare changedByUserId: string | null;
  declare changedAt: Date;
  declare reason: string | null;
  declare requestId: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class KotItemStatusHistoryModel extends Model<InferAttributes<KotItemStatusHistoryModel>, InferCreationAttributes<KotItemStatusHistoryModel>> {
  declare id: CreationOptional<string>;
  declare kotItemId: string;
  declare fromStatus: string | null;
  declare toStatus: string;
  declare changedByUserId: string | null;
  declare changedAt: Date;
  declare reason: string | null;
  declare requestId: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class KotNumberCounterModel extends Model<InferAttributes<KotNumberCounterModel>, InferCreationAttributes<KotNumberCounterModel>> {
  declare id: CreationOptional<string>;
  declare outletId: string;
  declare resetFrequency: 'NEVER' | 'DAILY' | 'MONTHLY' | 'YEARLY';
  declare periodKey: string;
  declare prefix: string;
  declare startingNumber: number;
  declare currentNumber: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class KotIdempotencyKeyModel extends Model<InferAttributes<KotIdempotencyKeyModel>, InferCreationAttributes<KotIdempotencyKeyModel>> {
  declare id: CreationOptional<string>;
  declare outletId: string;
  declare idempotencyKey: string;
  declare requestHash: string;
  declare kotId: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initKitchenModels(sequelize: Sequelize): void {
  KitchenModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
    code: { type: DataTypes.STRING(80), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
    isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_default' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'kitchens',
    modelName: 'Kitchen',
    timestamps: true,
    indexes: [
      { name: 'kitchens_outlet_id_idx', fields: ['outlet_id'] },
      { name: 'kitchens_code_idx', fields: ['outlet_id', 'code'], unique: true },
    ],
  });

  KitchenStationModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
    kitchenId: { type: DataTypes.UUID, allowNull: false, field: 'kitchen_id' },
    code: { type: DataTypes.STRING(80), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    stationType: { type: DataTypes.ENUM('HOT', 'COLD', 'GRILL', 'FRY', 'BAR', 'BAKERY', 'DESSERT', 'PACKING', 'GENERAL'), allowNull: false, field: 'station_type' },
    status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'kitchen_stations',
    modelName: 'KitchenStation',
    timestamps: true,
    indexes: [
      { name: 'kitchen_stations_kitchen_id_idx', fields: ['kitchen_id'] },
      { name: 'kitchen_stations_code_idx', fields: ['kitchen_id', 'code'], unique: true },
    ],
  });

  KotModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
    orderId: { type: DataTypes.UUID, allowNull: false, field: 'order_id' },
    kitchenId: { type: DataTypes.UUID, allowNull: false, field: 'kitchen_id' },
    kotNumber: { type: DataTypes.STRING(80), allowNull: false, field: 'kot_number' },
    status: { type: DataTypes.ENUM('DRAFT', 'QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'), allowNull: false, defaultValue: 'DRAFT' },
    priority: { type: DataTypes.ENUM('NORMAL', 'HIGH', 'URGENT'), allowNull: false, defaultValue: 'NORMAL' },
    orderType: { type: DataTypes.ENUM('DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'), allowNull: false, field: 'order_type' },
    source: { type: DataTypes.ENUM('POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN'), allowNull: false },
    tableReference: { type: DataTypes.STRING(120), allowNull: true, field: 'table_reference' },
    customerName: { type: DataTypes.STRING(200), allowNull: true, field: 'customer_name' },
    notes: { type: DataTypes.STRING(1000), allowNull: true },
    firedAt: { type: DataTypes.DATE, allowNull: true, field: 'fired_at' },
    startedAt: { type: DataTypes.DATE, allowNull: true, field: 'started_at' },
    readyAt: { type: DataTypes.DATE, allowNull: true, field: 'ready_at' },
    completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
    cancelledAt: { type: DataTypes.DATE, allowNull: true, field: 'cancelled_at' },
    voidReason: { type: DataTypes.STRING(500), allowNull: true, field: 'void_reason' },
    reprintCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'reprint_count' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'kots',
    modelName: 'Kot',
    timestamps: true,
    indexes: [
      { name: 'kots_outlet_id_idx', fields: ['outlet_id'] },
      { name: 'kots_order_id_idx', fields: ['order_id'] },
      { name: 'kots_kitchen_id_idx', fields: ['kitchen_id'] },
      { name: 'kots_number_idx', fields: ['outlet_id', 'kot_number'], unique: true },
      { name: 'kots_order_kitchen_idx', fields: ['order_id', 'kitchen_id'], unique: true },
      { name: 'kots_status_idx', fields: ['status'] },
      { name: 'kots_priority_idx', fields: ['priority'] },
    ],
  });

  KotItemModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    kotId: { type: DataTypes.UUID, allowNull: false, field: 'kot_id' },
    orderItemId: { type: DataTypes.UUID, allowNull: false, field: 'order_item_id' },
    menuItemId: { type: DataTypes.UUID, allowNull: true, field: 'menu_item_id' },
    stationId: { type: DataTypes.UUID, allowNull: false, field: 'station_id' },
    itemNameSnapshot: { type: DataTypes.STRING(200), allowNull: false, field: 'item_name_snapshot' },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    modifierSnapshot: { type: DataTypes.JSONB, allowNull: false, field: 'modifier_snapshot', defaultValue: [] },
    specialInstructions: { type: DataTypes.STRING(500), allowNull: true, field: 'special_instructions' },
    status: { type: DataTypes.ENUM('QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'), allowNull: false, defaultValue: 'QUEUED' },
    priority: { type: DataTypes.ENUM('NORMAL', 'HIGH', 'URGENT'), allowNull: false, defaultValue: 'NORMAL' },
    startedAt: { type: DataTypes.DATE, allowNull: true, field: 'started_at' },
    readyAt: { type: DataTypes.DATE, allowNull: true, field: 'ready_at' },
    completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
    cancelledAt: { type: DataTypes.DATE, allowNull: true, field: 'cancelled_at' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'kot_items',
    modelName: 'KotItem',
    timestamps: true,
    indexes: [
      { name: 'kot_items_kot_id_idx', fields: ['kot_id'] },
      { name: 'kot_items_order_item_id_idx', fields: ['order_item_id'], unique: true },
      { name: 'kot_items_station_id_idx', fields: ['station_id'] },
      { name: 'kot_items_status_idx', fields: ['status'] },
    ],
  });

  KotStatusHistoryModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    kotId: { type: DataTypes.UUID, allowNull: false, field: 'kot_id' },
    fromStatus: { type: DataTypes.STRING(40), allowNull: true, field: 'from_status' },
    toStatus: { type: DataTypes.STRING(40), allowNull: false, field: 'to_status' },
    changedByUserId: { type: DataTypes.UUID, allowNull: true, field: 'changed_by_user_id' },
    changedAt: { type: DataTypes.DATE, allowNull: false, field: 'changed_at', defaultValue: DataTypes.NOW },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    requestId: { type: DataTypes.STRING(120), allowNull: true, field: 'request_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'kot_status_history',
    modelName: 'KotStatusHistory',
    timestamps: true,
    indexes: [
      { name: 'kot_status_history_kot_id_idx', fields: ['kot_id'] },
      { name: 'kot_status_history_changed_at_idx', fields: ['changed_at'] },
    ],
  });

  KotItemStatusHistoryModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    kotItemId: { type: DataTypes.UUID, allowNull: false, field: 'kot_item_id' },
    fromStatus: { type: DataTypes.STRING(40), allowNull: true, field: 'from_status' },
    toStatus: { type: DataTypes.STRING(40), allowNull: false, field: 'to_status' },
    changedByUserId: { type: DataTypes.UUID, allowNull: true, field: 'changed_by_user_id' },
    changedAt: { type: DataTypes.DATE, allowNull: false, field: 'changed_at', defaultValue: DataTypes.NOW },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    requestId: { type: DataTypes.STRING(120), allowNull: true, field: 'request_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'kot_item_status_history',
    modelName: 'KotItemStatusHistory',
    timestamps: true,
    indexes: [
      { name: 'kot_item_status_history_kot_item_id_idx', fields: ['kot_item_id'] },
      { name: 'kot_item_status_history_changed_at_idx', fields: ['changed_at'] },
    ],
  });

  KotNumberCounterModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
    resetFrequency: { type: DataTypes.ENUM('NEVER', 'DAILY', 'MONTHLY', 'YEARLY'), allowNull: false, field: 'reset_frequency' },
    periodKey: { type: DataTypes.STRING(20), allowNull: false, field: 'period_key' },
    prefix: { type: DataTypes.STRING(40), allowNull: false },
    startingNumber: { type: DataTypes.INTEGER, allowNull: false, field: 'starting_number' },
    currentNumber: { type: DataTypes.INTEGER, allowNull: false, field: 'current_number' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'kot_number_counters',
    modelName: 'KotNumberCounter',
    timestamps: true,
    indexes: [
      { name: 'kot_number_counters_scope_idx', fields: ['outlet_id', 'reset_frequency', 'period_key'], unique: true },
    ],
  });

  KotIdempotencyKeyModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
    idempotencyKey: { type: DataTypes.STRING(120), allowNull: false, field: 'idempotency_key' },
    requestHash: { type: DataTypes.STRING(200), allowNull: false, field: 'request_hash' },
    kotId: { type: DataTypes.UUID, allowNull: true, field: 'kot_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'kot_idempotency_keys',
    modelName: 'KotIdempotencyKey',
    timestamps: true,
    indexes: [
      { name: 'kot_idempotency_keys_unique', fields: ['outlet_id', 'idempotency_key'], unique: true },
    ],
  });

  KotModel.hasMany(KotItemModel, { foreignKey: 'kotId', as: 'items' });
  KotModel.hasMany(KotStatusHistoryModel, { foreignKey: 'kotId', as: 'statusHistory' });
}
