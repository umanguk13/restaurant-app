import { DataTypes, QueryInterface, Sequelize } from 'sequelize';
import { foundationalPermissions } from '../../../access/domain/capabilities';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('aggregator_integrations', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onDelete: 'CASCADE' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onDelete: 'CASCADE' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onDelete: 'CASCADE' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onDelete: 'RESTRICT' },
    provider: { type: DataTypes.STRING(30), allowNull: false },
    external_account_reference: { type: DataTypes.STRING(200), allowNull: false },
    credential_reference: { type: DataTypes.STRING(500), allowNull: true },
    connection_mode: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'SANDBOX' },
    enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    created_by_user_id: { type: DataTypes.UUID, allowNull: false },
    updated_by_user_id: { type: DataTypes.UUID, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('aggregator_integrations', {
    fields: ['provider', 'external_account_reference'],
    type: 'unique',
    name: 'aggregator_integrations_provider_account_unique',
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE aggregator_integrations
      ADD CONSTRAINT aggregator_integrations_provider_check CHECK (provider IN ('ZOMATO', 'SWIGGY')),
      ADD CONSTRAINT aggregator_integrations_connection_mode_check CHECK (connection_mode IN ('SANDBOX', 'PRODUCTION'))
  `);
  await queryInterface.addIndex('aggregator_integrations', ['restaurant_id', 'outlet_id'], { name: 'aggregator_integrations_scope_idx' });

  await queryInterface.createTable('aggregator_external_events', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    integration_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'aggregator_integrations', key: 'id' }, onDelete: 'CASCADE' },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onDelete: 'CASCADE' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onDelete: 'CASCADE' },
    provider: { type: DataTypes.STRING(30), allowNull: false },
    external_event_id: { type: DataTypes.STRING(200), allowNull: false },
    event_type: { type: DataTypes.STRING(100), allowNull: false },
    status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'RECEIVED' },
    payload_sha256: { type: DataTypes.STRING(64), allowNull: false },
    normalized_order: { type: DataTypes.JSONB, allowNull: true },
    order_id: { type: DataTypes.UUID, allowNull: true },
    attempt_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    max_attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
    last_error_class: { type: DataTypes.STRING(30), allowNull: true },
    last_error_code: { type: DataTypes.STRING(80), allowNull: true },
    received_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    last_attempt_at: { type: DataTypes.DATE, allowNull: true },
    next_attempt_at: { type: DataTypes.DATE, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('aggregator_external_events', {
    fields: ['integration_id', 'external_event_id'],
    type: 'unique',
    name: 'aggregator_external_events_identity_unique',
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE aggregator_external_events
      ADD CONSTRAINT aggregator_external_events_provider_check CHECK (provider IN ('ZOMATO', 'SWIGGY')),
      ADD CONSTRAINT aggregator_external_events_status_check CHECK (status IN ('RECEIVED', 'PROCESSING', 'SUCCEEDED', 'RETRYABLE_FAILURE', 'TERMINAL_FAILURE')),
      ADD CONSTRAINT aggregator_external_events_attempts_check CHECK (attempt_count >= 0 AND max_attempts BETWEEN 1 AND 5 AND attempt_count <= max_attempts)
  `);
  await queryInterface.addIndex('aggregator_external_events', ['restaurant_id', 'received_at'], { name: 'aggregator_external_events_scope_received_idx' });
  await queryInterface.addIndex('aggregator_external_events', ['status', 'next_attempt_at'], { name: 'aggregator_external_events_retry_idx' });

  for (const permission of foundationalPermissions.filter((item) => item.domain === 'aggregator-integrations' || item.domain === 'aggregator-events')) {
    await queryInterface.sequelize.query(
      'INSERT INTO permissions (id, code, name, description, domain, action, scope, status, "createdAt", "updatedAt") VALUES (gen_random_uuid(), :code, :name, :description, :domain, :action, :scope, :status, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT (code) DO NOTHING',
      { replacements: { code: permission.code, name: permission.name, description: permission.description ?? null, domain: permission.domain, action: permission.action, scope: permission.scope, status: permission.status } },
    );
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    DELETE FROM role_permissions WHERE permission_id IN (
      SELECT id FROM permissions WHERE domain IN ('aggregator-integrations', 'aggregator-events')
    )
  `);
  await queryInterface.sequelize.query(`DELETE FROM permissions WHERE domain IN ('aggregator-integrations', 'aggregator-events')`);
  await queryInterface.dropTable('aggregator_external_events');
  await queryInterface.dropTable('aggregator_integrations');
}
