import { DataTypes, Op, QueryInterface, Sequelize } from 'sequelize';

const timestamp = {
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
};

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('kitchens', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    code: { type: DataTypes.STRING(80), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
    is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    ...timestamp,
  });
  await queryInterface.addConstraint('kitchens', { fields: ['outlet_id', 'code'], type: 'unique', name: 'kitchens_outlet_code_unique' });
  await queryInterface.sequelize.query('CREATE UNIQUE INDEX kitchens_default_unique ON kitchens (outlet_id) WHERE is_default = true;');

  await queryInterface.createTable('kitchen_stations', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    kitchen_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'kitchens', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    code: { type: DataTypes.STRING(80), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    station_type: { type: DataTypes.ENUM('HOT', 'COLD', 'GRILL', 'FRY', 'BAR', 'BAKERY', 'DESSERT', 'PACKING', 'GENERAL'), allowNull: false },
    status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    ...timestamp,
  });
  await queryInterface.addConstraint('kitchen_stations', { fields: ['kitchen_id', 'code'], type: 'unique', name: 'kitchen_stations_kitchen_code_unique' });
  await queryInterface.addConstraint('kitchen_stations', { fields: ['display_order'], type: 'check', where: { display_order: { [Op.gte]: 0 } }, name: 'kitchen_stations_display_order_non_negative' } as never);

  await queryInterface.createTable('kots', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    order_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    kitchen_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'kitchens', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    kot_number: { type: DataTypes.STRING(80), allowNull: false },
    status: { type: DataTypes.ENUM('DRAFT', 'QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'), allowNull: false, defaultValue: 'DRAFT' },
    priority: { type: DataTypes.ENUM('NORMAL', 'HIGH', 'URGENT'), allowNull: false, defaultValue: 'NORMAL' },
    order_type: { type: DataTypes.ENUM('DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'), allowNull: false },
    source: { type: DataTypes.ENUM('POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN'), allowNull: false },
    table_reference: { type: DataTypes.STRING(120), allowNull: true },
    customer_name: { type: DataTypes.STRING(200), allowNull: true },
    notes: { type: DataTypes.STRING(1000), allowNull: true },
    fired_at: { type: DataTypes.DATE, allowNull: true },
    started_at: { type: DataTypes.DATE, allowNull: true },
    ready_at: { type: DataTypes.DATE, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    cancelled_at: { type: DataTypes.DATE, allowNull: true },
    void_reason: { type: DataTypes.STRING(500), allowNull: true },
    reprint_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    ...timestamp,
  });
  await queryInterface.addConstraint('kots', { fields: ['outlet_id', 'kot_number'], type: 'unique', name: 'kots_outlet_number_unique' });
  await queryInterface.addConstraint('kots', { fields: ['order_id', 'kitchen_id'], type: 'unique', name: 'kots_order_kitchen_unique' });
  await queryInterface.addIndex('kots', ['status'], { name: 'kots_status_idx' });
  await queryInterface.addIndex('kots', ['priority'], { name: 'kots_priority_idx' });

  await queryInterface.createTable('kot_items', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    kot_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'kots', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    order_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'order_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    menu_item_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'menu_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'SET NULL' },
    station_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'kitchen_stations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    item_name_snapshot: { type: DataTypes.STRING(200), allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    modifier_snapshot: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    special_instructions: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM('QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'), allowNull: false, defaultValue: 'QUEUED' },
    priority: { type: DataTypes.ENUM('NORMAL', 'HIGH', 'URGENT'), allowNull: false, defaultValue: 'NORMAL' },
    started_at: { type: DataTypes.DATE, allowNull: true },
    ready_at: { type: DataTypes.DATE, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    cancelled_at: { type: DataTypes.DATE, allowNull: true },
    ...timestamp,
  });
  await queryInterface.addConstraint('kot_items', { fields: ['order_item_id'], type: 'unique', name: 'kot_items_order_item_unique' });
  await queryInterface.addIndex('kot_items', ['kot_id'], { name: 'kot_items_kot_id_idx' });
  await queryInterface.addIndex('kot_items', ['station_id'], { name: 'kot_items_station_id_idx' });

  await queryInterface.createTable('kot_status_history', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    kot_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'kots', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    from_status: { type: DataTypes.STRING(40), allowNull: true },
    to_status: { type: DataTypes.STRING(40), allowNull: false },
    changed_by_user_id: { type: DataTypes.UUID, allowNull: true },
    changed_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    request_id: { type: DataTypes.STRING(120), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addIndex('kot_status_history', ['kot_id'], { name: 'kot_status_history_kot_id_idx' });

  await queryInterface.createTable('kot_item_status_history', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    kot_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'kot_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    from_status: { type: DataTypes.STRING(40), allowNull: true },
    to_status: { type: DataTypes.STRING(40), allowNull: false },
    changed_by_user_id: { type: DataTypes.UUID, allowNull: true },
    changed_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    request_id: { type: DataTypes.STRING(120), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addIndex('kot_item_status_history', ['kot_item_id'], { name: 'kot_item_status_history_kot_item_id_idx' });

  await queryInterface.createTable('kot_number_counters', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    reset_frequency: { type: DataTypes.ENUM('NEVER', 'DAILY', 'MONTHLY', 'YEARLY'), allowNull: false },
    period_key: { type: DataTypes.STRING(20), allowNull: false },
    prefix: { type: DataTypes.STRING(40), allowNull: false },
    starting_number: { type: DataTypes.INTEGER, allowNull: false },
    current_number: { type: DataTypes.INTEGER, allowNull: false },
    ...timestamp,
  });
  await queryInterface.addConstraint('kot_number_counters', { fields: ['outlet_id', 'reset_frequency', 'period_key'], type: 'unique', name: 'kot_number_counters_scope_unique' });

  await queryInterface.createTable('kot_idempotency_keys', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    idempotency_key: { type: DataTypes.STRING(120), allowNull: false },
    request_hash: { type: DataTypes.STRING(200), allowNull: false },
    kot_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'kots', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'SET NULL' },
    ...timestamp,
  });
  await queryInterface.addConstraint('kot_idempotency_keys', { fields: ['outlet_id', 'idempotency_key'], type: 'unique', name: 'kot_idempotency_keys_unique' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('kot_idempotency_keys');
  await queryInterface.dropTable('kot_number_counters');
  await queryInterface.dropTable('kot_item_status_history');
  await queryInterface.dropTable('kot_status_history');
  await queryInterface.dropTable('kot_items');
  await queryInterface.dropTable('kots');
  await queryInterface.dropTable('kitchen_stations');
  await queryInterface.dropTable('kitchens');
}
