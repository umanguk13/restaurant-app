import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.transaction(async (transaction) => {
    await queryInterface.sequelize.query(`
      CREATE TABLE scoped_settings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        scope_type VARCHAR(20) NOT NULL,
        scope_id UUID NOT NULL,
        organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
        workspace_id UUID NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
        restaurant_id UUID NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
        outlet_id UUID NULL REFERENCES outlets(id) ON DELETE RESTRICT,
        key VARCHAR(120) NOT NULL,
        value BOOLEAN NOT NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT scoped_settings_scope_type_check CHECK (scope_type IN ('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET')),
        CONSTRAINT scoped_settings_scope_owner_check CHECK (
          (scope_type = 'ORGANIZATION' AND scope_id = organization_id AND workspace_id IS NULL AND restaurant_id IS NULL AND outlet_id IS NULL)
          OR (scope_type = 'WORKSPACE' AND scope_id = workspace_id AND workspace_id IS NOT NULL AND restaurant_id IS NULL AND outlet_id IS NULL)
          OR (scope_type = 'RESTAURANT' AND scope_id = restaurant_id AND workspace_id IS NOT NULL AND restaurant_id IS NOT NULL AND outlet_id IS NULL)
          OR (scope_type = 'OUTLET' AND scope_id = outlet_id AND workspace_id IS NOT NULL AND restaurant_id IS NOT NULL AND outlet_id IS NOT NULL)
        ),
        CONSTRAINT scoped_settings_scope_key_unique UNIQUE (scope_type, scope_id, key)
      )
    `, { transaction });
    await queryInterface.addIndex('scoped_settings', ['organization_id'], { name: 'scoped_settings_organization_id_idx', transaction });
    await queryInterface.addIndex('scoped_settings', ['workspace_id'], { name: 'scoped_settings_workspace_id_idx', transaction });
    await queryInterface.addIndex('scoped_settings', ['restaurant_id'], { name: 'scoped_settings_restaurant_id_idx', transaction });
    await queryInterface.addIndex('scoped_settings', ['outlet_id'], { name: 'scoped_settings_outlet_id_idx', transaction });
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.transaction(async (transaction) => {
    await queryInterface.dropTable('scoped_settings', { transaction });
  });
}
