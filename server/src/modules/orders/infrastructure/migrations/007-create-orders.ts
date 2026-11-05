import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const orderStatus = { type: DataTypes.ENUM('DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'), allowNull: false, defaultValue: 'DRAFT' };
const lifecycleFields = {
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
};

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('orders', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    order_number: { type: DataTypes.STRING(80), allowNull: false },
    order_type: { type: DataTypes.ENUM('DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'), allowNull: false },
    status: orderStatus,
    customer_id: { type: DataTypes.UUID, allowNull: true },
    table_id: { type: DataTypes.UUID, allowNull: true },
    ordering_session_id: { type: DataTypes.UUID, allowNull: true },
    source: { type: DataTypes.ENUM('POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN'), allowNull: false },
    currency: { type: DataTypes.STRING(10), allowNull: false },
    subtotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    discount_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    tax_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    service_charge_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    rounding_adjustment: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    grand_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    notes: { type: DataTypes.STRING(1000), allowNull: true },
    placed_at: { type: DataTypes.DATE, allowNull: true },
    confirmed_at: { type: DataTypes.DATE, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    cancelled_at: { type: DataTypes.DATE, allowNull: true },
    cancel_reason: { type: DataTypes.STRING(500), allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: false },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('orders', ['restaurant_id'], { name: 'orders_restaurant_id_idx' });
  await queryInterface.addIndex('orders', ['outlet_id'], { name: 'orders_outlet_id_idx' });
  await queryInterface.addIndex('orders', ['status'], { name: 'orders_status_idx' });
  await queryInterface.addIndex('orders', ['createdAt'], { name: 'orders_created_at_idx' });
  await queryInterface.addConstraint('orders', { fields: ['restaurant_id', 'order_number'], type: 'unique', name: 'orders_restaurant_order_number_unique' });
  await queryInterface.sequelize.query('CREATE UNIQUE INDEX orders_outlet_order_number_unique ON orders (restaurant_id, outlet_id, order_number) WHERE outlet_id IS NOT NULL;');
  await queryInterface.sequelize.query('CREATE UNIQUE INDEX orders_restaurant_order_number_null_outlet_unique ON orders (restaurant_id, order_number) WHERE outlet_id IS NULL;');

  await queryInterface.createTable('order_items', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    order_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    menu_item_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'menu_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'SET NULL' },
    sku: { type: DataTypes.STRING(120), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    unit_price: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    line_subtotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    discount_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    tax_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    line_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('order_items', ['order_id'], { name: 'order_items_order_id_idx' });

  await queryInterface.createTable('order_item_modifiers', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    order_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'order_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    modifier_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'modifiers', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'SET NULL' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    price_adjustment: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    total_adjustment: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('order_item_modifiers', ['order_item_id'], { name: 'order_item_modifiers_order_item_id_idx' });

  await queryInterface.createTable('order_discounts', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    order_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: true },
    type: { type: DataTypes.ENUM('PERCENTAGE', 'FIXED'), allowNull: false },
    value: { type: DataTypes.DECIMAL(14, 4), allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('order_discounts', ['order_id'], { name: 'order_discounts_order_id_idx' });

  await queryInterface.createTable('order_taxes', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    order_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    tax_category_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'tax_categories', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'SET NULL' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    rate: { type: DataTypes.DECIMAL(8, 4), allowNull: false },
    taxable_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('order_taxes', ['order_id'], { name: 'order_taxes_order_id_idx' });

  await queryInterface.createTable('order_payments', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    order_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    payment_method: { type: DataTypes.ENUM('CASH', 'CARD', 'UPI', 'ONLINE', 'OTHER'), allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    status: { type: DataTypes.ENUM('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'), allowNull: false },
    reference: { type: DataTypes.STRING(120), allowNull: true },
    paid_at: { type: DataTypes.DATE, allowNull: true },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('order_payments', ['order_id'], { name: 'order_payments_order_id_idx' });

  await queryInterface.createTable('order_status_history', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    order_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    from_status: { type: DataTypes.ENUM('DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'), allowNull: true },
    to_status: { type: DataTypes.ENUM('DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'), allowNull: false },
    changed_by: { type: DataTypes.UUID, allowNull: true },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    metadata: { type: DataTypes.JSONB, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addIndex('order_status_history', ['order_id'], { name: 'order_status_history_order_id_idx' });
  await queryInterface.addIndex('order_status_history', ['createdAt'], { name: 'order_status_history_created_at_idx' });

  await queryInterface.createTable('order_number_counters', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    reset_frequency: { type: DataTypes.ENUM('NEVER', 'DAILY', 'MONTHLY', 'YEARLY'), allowNull: false },
    period_key: { type: DataTypes.STRING(20), allowNull: false },
    prefix: { type: DataTypes.STRING(40), allowNull: false },
    starting_number: { type: DataTypes.INTEGER, allowNull: false },
    current_number: { type: DataTypes.INTEGER, allowNull: false },
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('order_number_counters', { fields: ['restaurant_id', 'outlet_id', 'reset_frequency', 'period_key'], type: 'unique', name: 'order_number_counters_scope_unique' });

  await queryInterface.createTable('order_idempotency_keys', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    idempotency_key: { type: DataTypes.STRING(120), allowNull: false },
    request_hash: { type: DataTypes.STRING(200), allowNull: false },
    order_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'SET NULL' },
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('order_idempotency_keys', { fields: ['restaurant_id', 'outlet_id', 'idempotency_key'], type: 'unique', name: 'order_idempotency_keys_unique' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('order_idempotency_keys');
  await queryInterface.dropTable('order_number_counters');
  await queryInterface.dropTable('order_status_history');
  await queryInterface.dropTable('order_payments');
  await queryInterface.dropTable('order_taxes');
  await queryInterface.dropTable('order_discounts');
  await queryInterface.dropTable('order_item_modifiers');
  await queryInterface.dropTable('order_items');
  await queryInterface.dropTable('orders');
}
