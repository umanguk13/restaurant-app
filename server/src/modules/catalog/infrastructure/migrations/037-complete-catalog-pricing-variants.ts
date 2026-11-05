import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('menu_item_variants', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    menu_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menu_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(160), allowNull: false },
    sku: { type: DataTypes.STRING(120), allowNull: false },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'DRAFT' },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  });
  await queryInterface.addIndex('menu_item_variants', ['menu_item_id'], { name: 'menu_item_variants_item_idx' });
  await queryInterface.addIndex('menu_item_variants', ['menu_item_id', 'sku'], {
    name: 'menu_item_variants_item_sku_unique',
    unique: true,
    where: { deletedAt: null },
  });

  await queryInterface.createTable('restaurant_catalog_pricing', {
    restaurant_id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    pricing_mode: { type: DataTypes.ENUM('COMMON_WITH_OVERRIDES', 'INDEPENDENT_OUTLET'), allowNull: false, defaultValue: 'COMMON_WITH_OVERRIDES' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });

  await queryInterface.addColumn('menu_item_prices', 'variant_id', {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'menu_item_variants', key: 'id' },
    onUpdate: 'RESTRICT',
    onDelete: 'RESTRICT',
  });
  await queryInterface.sequelize.query('DROP INDEX IF EXISTS menu_item_prices_default_restaurant_unique;');
  await queryInterface.sequelize.query('DROP INDEX IF EXISTS menu_item_prices_default_outlet_unique;');
  await queryInterface.sequelize.query(`
    CREATE UNIQUE INDEX menu_item_prices_default_restaurant_unique
      ON menu_item_prices (menu_item_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid))
      WHERE is_default = true AND outlet_id IS NULL AND "deletedAt" IS NULL;
    CREATE UNIQUE INDEX menu_item_prices_default_outlet_unique
      ON menu_item_prices (menu_item_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid), outlet_id)
      WHERE is_default = true AND outlet_id IS NOT NULL AND "deletedAt" IS NULL;
  `);
  await queryInterface.addIndex('menu_item_prices', ['variant_id'], { name: 'menu_item_prices_variant_id_idx' });

  await queryInterface.removeConstraint('menu_item_availability', 'menu_item_availability_unique');
  await queryInterface.sequelize.query(`
    CREATE UNIQUE INDEX menu_item_availability_assignment_unique
      ON menu_item_availability (menu_item_id, outlet_id)
      WHERE outlet_id IS NOT NULL AND "deletedAt" IS NULL;
  `);

  await queryInterface.addColumn('order_items', 'variant_id', {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'menu_item_variants', key: 'id' },
    onUpdate: 'RESTRICT',
    onDelete: 'SET NULL',
  });
  await queryInterface.addColumn('order_items', 'variant_name', { type: DataTypes.STRING(160), allowNull: true });
  await queryInterface.addColumn('order_items', 'variant_sku', { type: DataTypes.STRING(120), allowNull: true });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeColumn('order_items', 'variant_sku');
  await queryInterface.removeColumn('order_items', 'variant_name');
  await queryInterface.removeColumn('order_items', 'variant_id');
  await queryInterface.sequelize.query('DROP INDEX IF EXISTS menu_item_availability_assignment_unique;');
  await queryInterface.addConstraint('menu_item_availability', {
    fields: ['menu_item_id', 'outlet_id'],
    type: 'unique',
    name: 'menu_item_availability_unique',
  });
  await queryInterface.removeIndex('menu_item_prices', 'menu_item_prices_variant_id_idx');
  await queryInterface.sequelize.query('DROP INDEX IF EXISTS menu_item_prices_default_restaurant_unique;');
  await queryInterface.sequelize.query('DROP INDEX IF EXISTS menu_item_prices_default_outlet_unique;');
  await queryInterface.sequelize.query(`
    CREATE UNIQUE INDEX menu_item_prices_default_restaurant_unique
      ON menu_item_prices (menu_item_id)
      WHERE is_default = true AND outlet_id IS NULL AND "deletedAt" IS NULL;
    CREATE UNIQUE INDEX menu_item_prices_default_outlet_unique
      ON menu_item_prices (menu_item_id, outlet_id)
      WHERE is_default = true AND outlet_id IS NOT NULL AND "deletedAt" IS NULL;
  `);
  await queryInterface.removeColumn('menu_item_prices', 'variant_id');
  await queryInterface.dropTable('restaurant_catalog_pricing');
  await queryInterface.dropTable('menu_item_variants');
}
