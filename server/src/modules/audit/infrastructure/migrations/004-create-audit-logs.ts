import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('audit_logs', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false },
    workspace_id: { type: DataTypes.UUID, allowNull: true },
    restaurant_id: { type: DataTypes.UUID, allowNull: true },
    outlet_id: { type: DataTypes.UUID, allowNull: true },
    actor_type: { type: DataTypes.ENUM('USER', 'SYSTEM', 'ANONYMOUS'), allowNull: false },
    actor_user_id: { type: DataTypes.UUID, allowNull: true },
    session_id: { type: DataTypes.UUID, allowNull: true },
    request_id: { type: DataTypes.STRING(120), allowNull: true },
    action: { type: DataTypes.STRING(80), allowNull: false },
    domain: { type: DataTypes.STRING(80), allowNull: false },
    resource_type: { type: DataTypes.STRING(120), allowNull: true },
    resource_id: { type: DataTypes.UUID, allowNull: true },
    scope_type: { type: DataTypes.ENUM('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'), allowNull: false },
    scope_id: { type: DataTypes.UUID, allowNull: false },
    status: { type: DataTypes.ENUM('SUCCESS', 'FAILURE', 'DENIED'), allowNull: false },
    ip_address: { type: DataTypes.STRING(64), allowNull: true },
    user_agent: { type: DataTypes.STRING(500), allowNull: true },
    metadata: { type: DataTypes.JSONB, allowNull: true },
    before_state: { type: DataTypes.JSONB, allowNull: true },
    after_state: { type: DataTypes.JSONB, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });

  await queryInterface.addIndex('audit_logs', ['organization_id', 'createdAt'], { name: 'audit_logs_organization_created_at_idx' });
  await queryInterface.addIndex('audit_logs', ['workspace_id', 'createdAt'], { name: 'audit_logs_workspace_created_at_idx' });
  await queryInterface.addIndex('audit_logs', ['restaurant_id', 'createdAt'], { name: 'audit_logs_restaurant_created_at_idx' });
  await queryInterface.addIndex('audit_logs', ['outlet_id', 'createdAt'], { name: 'audit_logs_outlet_created_at_idx' });
  await queryInterface.addIndex('audit_logs', ['actor_user_id', 'createdAt'], { name: 'audit_logs_actor_created_at_idx' });
  await queryInterface.addIndex('audit_logs', ['resource_type', 'resource_id', 'createdAt'], { name: 'audit_logs_resource_created_at_idx' });
  await queryInterface.addIndex('audit_logs', ['request_id'], { name: 'audit_logs_request_id_idx' });
  await queryInterface.addIndex('audit_logs', ['action', 'createdAt'], { name: 'audit_logs_action_created_at_idx' });
  await queryInterface.addIndex('audit_logs', ['domain', 'createdAt'], { name: 'audit_logs_domain_created_at_idx' });
  await queryInterface.addIndex('audit_logs', ['createdAt'], { name: 'audit_logs_created_at_idx' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('audit_logs');
}
