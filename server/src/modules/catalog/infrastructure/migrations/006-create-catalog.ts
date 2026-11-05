import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const catalogStatus = { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'DRAFT' };
const lifecycleFields = {
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  deletedAt: { type: DataTypes.DATE, allowNull: true },
};

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('menus', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    status: catalogStatus,
    is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    valid_from: { type: DataTypes.DATE, allowNull: true },
    valid_to: { type: DataTypes.DATE, allowNull: true },
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('menus', { fields: ['restaurant_id', 'code'], type: 'unique', name: 'menus_restaurant_code_unique' });
  await queryInterface.addIndex('menus', ['restaurant_id', 'is_default'], { name: 'menus_restaurant_default_idx' });
  await queryInterface.addIndex('menus', ['restaurant_id'], { name: 'menus_restaurant_id_idx' });
  await queryInterface.sequelize.query('CREATE UNIQUE INDEX menus_default_unique ON menus (restaurant_id) WHERE is_default = true AND "deletedAt" IS NULL;');

  await queryInterface.createTable('menu_categories', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    menu_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menus', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    parent_category_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'menu_categories', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    image_url: { type: DataTypes.STRING(500), allowNull: true },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    status: catalogStatus,
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('menu_categories', { fields: ['menu_id', 'code'], type: 'unique', name: 'menu_categories_menu_code_unique' });
  await queryInterface.addIndex('menu_categories', ['menu_id'], { name: 'menu_categories_menu_id_idx' });
  await queryInterface.addIndex('menu_categories', ['parent_category_id'], { name: 'menu_categories_parent_idx' });

  await queryInterface.createTable('tax_categories', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    rate: { type: DataTypes.DECIMAL(8, 4), allowNull: false },
    is_inclusive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    status: catalogStatus,
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('tax_categories', { fields: ['restaurant_id', 'code'], type: 'unique', name: 'tax_categories_restaurant_code_unique' });
  await queryInterface.addIndex('tax_categories', ['restaurant_id'], { name: 'tax_categories_restaurant_id_idx' });
  await queryInterface.sequelize.query('ALTER TABLE tax_categories ADD CONSTRAINT tax_categories_rate_check CHECK (rate >= 0);');

  await queryInterface.createTable('modifier_groups', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    selection_type: { type: DataTypes.ENUM('SINGLE', 'MULTIPLE'), allowNull: false },
    min_selections: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    max_selections: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    is_required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    status: catalogStatus,
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('modifier_groups', { fields: ['restaurant_id', 'code'], type: 'unique', name: 'modifier_groups_restaurant_code_unique' });
  await queryInterface.addIndex('modifier_groups', ['restaurant_id'], { name: 'modifier_groups_restaurant_id_idx' });
  await queryInterface.sequelize.query('ALTER TABLE modifier_groups ADD CONSTRAINT modifier_groups_selection_check CHECK (min_selections >= 0 AND max_selections >= 1 AND min_selections <= max_selections);');

  await queryInterface.createTable('menu_items', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    menu_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menus', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    category_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menu_categories', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    sku: { type: DataTypes.STRING(120), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    short_name: { type: DataTypes.STRING(120), allowNull: true },
    description: { type: DataTypes.STRING(500), allowNull: true },
    image_url: { type: DataTypes.STRING(500), allowNull: true },
    status: catalogStatus,
    item_type: { type: DataTypes.ENUM('FOOD', 'BEVERAGE', 'COMBO', 'ADDON', 'OTHER'), allowNull: false },
    is_vegetarian: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    is_vegan: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    is_available: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    preparation_time_minutes: { type: DataTypes.INTEGER, allowNull: true },
    calorie_info: { type: DataTypes.STRING(80), allowNull: true },
    tax_category_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'tax_categories', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'SET NULL' },
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('menu_items', { fields: ['restaurant_id', 'sku'], type: 'unique', name: 'menu_items_restaurant_sku_unique' });
  await queryInterface.addIndex('menu_items', ['menu_id'], { name: 'menu_items_menu_id_idx' });
  await queryInterface.addIndex('menu_items', ['category_id'], { name: 'menu_items_category_id_idx' });

  await queryInterface.createTable('menu_item_prices', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    menu_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menu_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    price: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    compare_at_price: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    currency: { type: DataTypes.STRING(10), allowNull: false },
    effective_from: { type: DataTypes.DATE, allowNull: true },
    effective_to: { type: DataTypes.DATE, allowNull: true },
    is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    status: catalogStatus,
    ...lifecycleFields,
  });
  await queryInterface.addIndex('menu_item_prices', ['menu_item_id'], { name: 'menu_item_prices_menu_item_id_idx' });
  await queryInterface.addIndex('menu_item_prices', ['outlet_id'], { name: 'menu_item_prices_outlet_id_idx' });
  await queryInterface.sequelize.query('CREATE UNIQUE INDEX menu_item_prices_default_restaurant_unique ON menu_item_prices (menu_item_id) WHERE is_default = true AND outlet_id IS NULL AND "deletedAt" IS NULL;');
  await queryInterface.sequelize.query('CREATE UNIQUE INDEX menu_item_prices_default_outlet_unique ON menu_item_prices (menu_item_id, outlet_id) WHERE is_default = true AND outlet_id IS NOT NULL AND "deletedAt" IS NULL;');
  await queryInterface.sequelize.query('ALTER TABLE menu_item_prices ADD CONSTRAINT menu_item_prices_effective_range_check CHECK (effective_from IS NULL OR effective_to IS NULL OR effective_to >= effective_from);');
  await queryInterface.sequelize.query('ALTER TABLE menu_item_prices ADD CONSTRAINT menu_item_prices_non_negative_check CHECK (price >= 0 AND (compare_at_price IS NULL OR compare_at_price >= 0));');

  await queryInterface.createTable('modifiers', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    modifier_group_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'modifier_groups', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    price_adjustment: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    status: catalogStatus,
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('modifiers', { fields: ['modifier_group_id', 'code'], type: 'unique', name: 'modifiers_group_code_unique' });
  await queryInterface.addIndex('modifiers', ['modifier_group_id'], { name: 'modifiers_group_id_idx' });

  await queryInterface.createTable('menu_item_modifier_groups', {
    menu_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menu_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    modifier_group_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'modifier_groups', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  });
  await queryInterface.addConstraint('menu_item_modifier_groups', { fields: ['menu_item_id', 'modifier_group_id'], type: 'unique', name: 'menu_item_modifier_groups_unique' });

  await queryInterface.createTable('menu_item_availability', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    menu_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menu_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    is_available: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    available_from: { type: DataTypes.DATE, allowNull: true },
    available_to: { type: DataTypes.DATE, allowNull: true },
    ...lifecycleFields,
  });
  await queryInterface.addConstraint('menu_item_availability', { fields: ['menu_item_id', 'outlet_id'], type: 'unique', name: 'menu_item_availability_unique' });
  await queryInterface.addIndex('menu_item_availability', ['menu_item_id'], { name: 'menu_item_availability_item_idx' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('menu_item_availability');
  await queryInterface.dropTable('menu_item_modifier_groups');
  await queryInterface.dropTable('modifiers');
  await queryInterface.dropTable('menu_item_prices');
  await queryInterface.dropTable('menu_items');
  await queryInterface.dropTable('modifier_groups');
  await queryInterface.dropTable('tax_categories');
  await queryInterface.dropTable('menu_categories');
  await queryInterface.dropTable('menus');
}