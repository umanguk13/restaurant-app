import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const capabilities = [
  { action: 'READ', name: 'Read inventory reorder configuration', description: 'View inventory reorder configuration and stock alerts.' },
  { action: 'MANAGE', name: 'Manage inventory reorder configuration', description: 'Create and update inventory reorder configuration without mutating stock.' },
];
const scopes = ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'];

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('inventory_reorder_configs', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
    inventory_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    reorder_point: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    reorder_quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    maximum_stock_level: { type: DataTypes.DECIMAL(18, 6), allowNull: true },
    enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('inventory_reorder_configs', {
    fields: ['inventory_item_id', 'outlet_id'],
    type: 'unique',
    name: 'inventory_reorder_configs_item_outlet_unique',
  });
  await queryInterface.addIndex('inventory_reorder_configs', ['restaurant_id', 'outlet_id'], {
    name: 'inventory_reorder_configs_restaurant_outlet_idx',
  });
  await queryInterface.addIndex('inventory_reorder_configs', ['enabled'], {
    name: 'inventory_reorder_configs_enabled_idx',
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE inventory_reorder_configs
      ADD CONSTRAINT inventory_reorder_configs_thresholds_check CHECK (
        reorder_point >= 0
        AND reorder_quantity > 0
        AND (maximum_stock_level IS NULL OR (
          maximum_stock_level >= reorder_point
          AND maximum_stock_level >= reorder_quantity
        ))
      )
  `);

  for (const scope of scopes) {
    for (const capability of capabilities) {
      const code = `inventory-reorder.${capability.action}.${scope}`.toLowerCase();
      await queryInterface.sequelize.query(
        `INSERT INTO permissions
          (id, code, name, description, domain, action, scope, status, "createdAt", "updatedAt", "deletedAt")
         VALUES
          (gen_random_uuid(), :code, :name, :description, 'inventory-reorder', :action, :scope, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL)
         ON CONFLICT (code) DO NOTHING`,
        { replacements: { code, ...capability, scope } },
      );
    }
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeConstraint('inventory_reorder_configs', 'inventory_reorder_configs_thresholds_check');
  await queryInterface.dropTable('inventory_reorder_configs');
  const codes = scopes.flatMap((scope) =>
    capabilities.map((capability) => `inventory-reorder.${capability.action}.${scope}`.toLowerCase()),
  );
  await queryInterface.sequelize.query(
    `DELETE FROM role_permissions
     WHERE permission_id IN (SELECT id FROM permissions WHERE code IN (:codes))`,
    { replacements: { codes } },
  );
  await queryInterface.sequelize.query(
    'DELETE FROM permissions WHERE code IN (:codes)',
    { replacements: { codes } },
  );
}
