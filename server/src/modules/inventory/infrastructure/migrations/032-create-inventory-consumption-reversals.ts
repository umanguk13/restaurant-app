import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const movementTypes = [
  'OPENING_BALANCE',
  'PURCHASE_RECEIPT',
  'ADJUSTMENT_IN',
  'ADJUSTMENT_OUT',
  'TRANSFER_OUT',
  'TRANSFER_IN',
  'SALE_CONSUMPTION',
  'WASTE',
  'DAMAGE',
  'RETURN_IN',
  'RETURN_OUT',
  'RESERVATION',
  'RELEASE',
  'CORRECTION',
];

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    ALTER TYPE enum_stock_movements_movement_type
      ADD VALUE IF NOT EXISTS 'SALE_CONSUMPTION_REVERSAL'
  `);

  await queryInterface.createTable('inventory_consumption_reversals', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    order_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'orders', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    consumption_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_consumptions', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'REVERSED' },
    idempotency_key: { type: DataTypes.STRING(120), allowNull: false },
    request_hash: { type: DataTypes.STRING(64), allowNull: false },
    created_by: { type: DataTypes.UUID, allowNull: true, references: { model: 'users', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('inventory_consumption_reversals', {
    fields: ['consumption_id'],
    type: 'unique',
    name: 'inventory_consumption_reversals_consumption_unique',
  });
  await queryInterface.addConstraint('inventory_consumption_reversals', {
    fields: ['restaurant_id', 'idempotency_key'],
    type: 'unique',
    name: 'inventory_consumption_reversals_idempotency_unique',
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE inventory_consumption_reversals
      ADD CONSTRAINT inventory_consumption_reversals_status_check CHECK (status = 'REVERSED')
  `);
  for (const field of ['organization_id', 'workspace_id', 'restaurant_id', 'outlet_id', 'order_id', 'consumption_id', 'created_at']) {
    await queryInterface.addIndex('inventory_consumption_reversals', [field], {
      name: `inventory_consumption_reversals_${field}_idx`,
    });
  }

  await queryInterface.createTable('inventory_consumption_reversal_lines', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    reversal_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_consumption_reversals', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    consumption_line_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_consumption_lines', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    inventory_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    reversed_quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    unit_code: { type: DataTypes.STRING(80), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('inventory_consumption_reversal_lines', {
    fields: ['reversal_id', 'consumption_line_id'],
    type: 'unique',
    name: 'inventory_consumption_reversal_lines_source_unique',
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE inventory_consumption_reversal_lines
      ADD CONSTRAINT inventory_consumption_reversal_lines_positive_quantity_check CHECK (reversed_quantity > 0)
  `);
  for (const field of ['reversal_id', 'consumption_line_id', 'inventory_item_id', 'created_at']) {
    await queryInterface.addIndex('inventory_consumption_reversal_lines', [field], {
      name: `inventory_consumption_reversal_lines_${field}_idx`,
    });
  }

  await queryInterface.sequelize.query(`
    CREATE FUNCTION reject_inventory_consumption_reversal_mutation() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'Inventory consumption reversal history is immutable';
    END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER inventory_consumption_reversals_immutable
      BEFORE UPDATE OR DELETE ON inventory_consumption_reversals
      FOR EACH ROW EXECUTE FUNCTION reject_inventory_consumption_reversal_mutation();
    CREATE TRIGGER inventory_consumption_reversal_lines_immutable
      BEFORE UPDATE OR DELETE ON inventory_consumption_reversal_lines
      FOR EACH ROW EXECUTE FUNCTION reject_inventory_consumption_reversal_mutation();
  `);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM stock_movements WHERE movement_type::text = 'SALE_CONSUMPTION_REVERSAL') THEN
        RAISE EXCEPTION 'Cannot roll back inventory consumption reversal migration while reversal movements exist';
      END IF;
    END;
    $$;
    DROP TRIGGER IF EXISTS inventory_consumption_reversal_lines_immutable ON inventory_consumption_reversal_lines;
    DROP TRIGGER IF EXISTS inventory_consumption_reversals_immutable ON inventory_consumption_reversals;
    DROP FUNCTION IF EXISTS reject_inventory_consumption_reversal_mutation();
  `);
  await queryInterface.dropTable('inventory_consumption_reversal_lines');
  await queryInterface.dropTable('inventory_consumption_reversals');
  await queryInterface.sequelize.query(`
    ALTER TABLE stock_movements ALTER COLUMN movement_type TYPE TEXT USING movement_type::text;
    DROP TYPE enum_stock_movements_movement_type;
    CREATE TYPE enum_stock_movements_movement_type AS ENUM (${movementTypes.map((type) => `'${type}'`).join(', ')});
    ALTER TABLE stock_movements ALTER COLUMN movement_type TYPE enum_stock_movements_movement_type
      USING movement_type::enum_stock_movements_movement_type;
  `);
}
