import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const actions = [
  ['READ', 'Read inventory recipes', 'View outlet recipes and theoretical consumption previews.'],
  ['MANAGE', 'Manage inventory recipes', 'Create and manage draft, active, and archived recipes.'],
  ['PREVIEW', 'Preview inventory recipe consumption', 'Calculate theoretical recipe consumption without mutating stock.'],
] as const;
const scopes = ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'];

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('inventory_recipes', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    menu_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'menu_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(1000), allowNull: true },
    version: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'DRAFT' },
    yield_quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    yield_unit_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_units', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    yield_unit_code: { type: DataTypes.STRING(80), allowNull: false },
    yield_unit_symbol: { type: DataTypes.STRING(20), allowNull: true },
    effective_from: { type: DataTypes.DATEONLY, allowNull: true },
    effective_to: { type: DataTypes.DATEONLY, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('inventory_recipes', {
    fields: ['menu_item_id', 'outlet_id', 'version'],
    type: 'unique',
    name: 'inventory_recipes_version_unique',
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE inventory_recipes
      ADD CONSTRAINT inventory_recipes_status_check CHECK (status IN ('DRAFT', 'ACTIVE', 'ARCHIVED')),
      ADD CONSTRAINT inventory_recipes_positive_values_check CHECK (version > 0 AND yield_quantity > 0)
  `);
  await queryInterface.addIndex('inventory_recipes', ['restaurant_id'], { name: 'inventory_recipes_restaurant_idx' });
  await queryInterface.addIndex('inventory_recipes', ['outlet_id'], { name: 'inventory_recipes_outlet_idx' });
  await queryInterface.addIndex('inventory_recipes', ['menu_item_id'], { name: 'inventory_recipes_menu_item_idx' });
  await queryInterface.addIndex('inventory_recipes', ['status'], { name: 'inventory_recipes_status_idx' });
  await queryInterface.sequelize.query(
    "CREATE UNIQUE INDEX inventory_recipes_one_active_idx ON inventory_recipes (menu_item_id, outlet_id) WHERE status = 'ACTIVE'",
  );

  await queryInterface.createTable('inventory_recipe_components', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    recipe_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_recipes', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    inventory_item_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_items', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    unit_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'inventory_units', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    unit_code: { type: DataTypes.STRING(80), allowNull: false },
    unit_symbol: { type: DataTypes.STRING(20), allowNull: true },
    unit_type: { type: DataTypes.STRING(20), allowNull: false },
    unit_base_unit_code: { type: DataTypes.STRING(80), allowNull: true },
    unit_conversion_factor: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    converted_base_quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    base_unit_code: { type: DataTypes.STRING(80), allowNull: false },
    waste_percent: { type: DataTypes.DECIMAL(7, 4), allowNull: false, defaultValue: 0 },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE inventory_recipe_components
      ADD CONSTRAINT inventory_recipe_components_valid_values_check CHECK (
        quantity > 0 AND waste_percent >= 0 AND waste_percent < 100
        AND unit_conversion_factor > 0 AND converted_base_quantity > 0
      )
  `);
  await queryInterface.addIndex('inventory_recipe_components', ['recipe_id'], { name: 'inventory_recipe_components_recipe_idx' });
  await queryInterface.addIndex('inventory_recipe_components', ['inventory_item_id'], { name: 'inventory_recipe_components_item_idx' });

  for (const scope of scopes) {
    for (const [action, name, description] of actions) {
      const code = `inventory-recipes.${action}.${scope}`.toLowerCase();
      await queryInterface.sequelize.query(
        `INSERT INTO permissions
          (id, code, name, description, domain, action, scope, status, "createdAt", "updatedAt", "deletedAt")
         VALUES
          (gen_random_uuid(), :code, :name, :description, 'inventory-recipes', :action, :scope, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL)
         ON CONFLICT (code) DO NOTHING`,
        { replacements: { code, name, description, action, scope } },
      );
    }
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  const codes = scopes.flatMap((scope) => actions.map(([action]) => `inventory-recipes.${action}.${scope}`.toLowerCase()));
  await queryInterface.sequelize.query(
    `DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE code IN (:codes))`,
    { replacements: { codes } },
  );
  await queryInterface.sequelize.query('DELETE FROM permissions WHERE code IN (:codes)', { replacements: { codes } });
  await queryInterface.dropTable('inventory_recipe_components');
  await queryInterface.dropTable('inventory_recipes');
}
