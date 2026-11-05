import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('inventory_consumptions', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    order_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'COMPLETED' },
    idempotency_key: { type: DataTypes.STRING(120), allowNull: false },
    request_hash: { type: DataTypes.STRING(64), allowNull: false },
    created_by: { type: DataTypes.UUID, allowNull: true, references: { model: 'users', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('inventory_consumptions', {
    fields: ['order_id'],
    type: 'unique',
    name: 'inventory_consumptions_order_unique',
  });
  await queryInterface.addConstraint('inventory_consumptions', {
    fields: ['restaurant_id', 'idempotency_key'],
    type: 'unique',
    name: 'inventory_consumptions_idempotency_unique',
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE inventory_consumptions
      ADD CONSTRAINT inventory_consumptions_status_check CHECK (status = 'COMPLETED')
  `);
  for (const field of ['organization_id', 'workspace_id', 'restaurant_id', 'outlet_id', 'created_at']) {
    await queryInterface.addIndex('inventory_consumptions', [field], { name: `inventory_consumptions_${field}_idx` });
  }

  await queryInterface.createTable('inventory_consumption_lines', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    consumption_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_consumptions', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    order_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'order_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    menu_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menu_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    menu_item_name: { type: DataTypes.STRING(200), allowNull: false },
    recipe_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_recipes', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    recipe_version: { type: DataTypes.INTEGER, allowNull: false },
    recipe_name: { type: DataTypes.STRING(200), allowNull: false },
    recipe_component_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_recipe_components', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    inventory_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    inventory_item_name: { type: DataTypes.STRING(200), allowNull: false },
    sku: { type: DataTypes.STRING(120), allowNull: false },
    sold_quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    source_quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    source_unit_code: { type: DataTypes.STRING(80), allowNull: false },
    source_unit_symbol: { type: DataTypes.STRING(20), allowNull: true },
    conversion_factor: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    waste_percent: { type: DataTypes.DECIMAL(7, 4), allowNull: false },
    converted_quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    converted_unit_code: { type: DataTypes.STRING(80), allowNull: false },
    consumed_quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    consumed_unit_code: { type: DataTypes.STRING(80), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE inventory_consumption_lines
      ADD CONSTRAINT inventory_consumption_lines_positive_values_check CHECK (
        recipe_version > 0 AND sold_quantity > 0 AND source_quantity > 0
        AND conversion_factor > 0 AND waste_percent >= 0 AND waste_percent < 100
        AND converted_quantity > 0 AND consumed_quantity > 0
      )
  `);
  for (const field of ['consumption_id', 'order_item_id', 'recipe_id', 'inventory_item_id', 'created_at']) {
    await queryInterface.addIndex('inventory_consumption_lines', [field], { name: `inventory_consumption_lines_${field}_idx` });
  }

  await queryInterface.sequelize.query(`
    CREATE FUNCTION reject_inventory_consumption_mutation() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'Inventory consumption history is immutable';
    END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER inventory_consumptions_immutable
      BEFORE UPDATE OR DELETE ON inventory_consumptions
      FOR EACH ROW EXECUTE FUNCTION reject_inventory_consumption_mutation();
    CREATE TRIGGER inventory_consumption_lines_immutable
      BEFORE UPDATE OR DELETE ON inventory_consumption_lines
      FOR EACH ROW EXECUTE FUNCTION reject_inventory_consumption_mutation();
  `);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    DROP TRIGGER IF EXISTS inventory_consumption_lines_immutable ON inventory_consumption_lines;
    DROP TRIGGER IF EXISTS inventory_consumptions_immutable ON inventory_consumptions;
    DROP FUNCTION IF EXISTS reject_inventory_consumption_mutation();
  `);
  await queryInterface.dropTable('inventory_consumption_lines');
  await queryInterface.dropTable('inventory_consumptions');
}
