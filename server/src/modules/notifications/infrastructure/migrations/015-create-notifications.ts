import { DataTypes, QueryInterface, Sequelize } from 'sequelize';
import { foundationalPermissions } from '../../../access/domain/capabilities';

export async function up(queryInterface: QueryInterface): Promise<void> {
  for (const permission of foundationalPermissions.filter((item) => item.domain === 'notifications')) {
    await queryInterface.sequelize.query('INSERT INTO permissions (id, code, name, description, domain, action, scope, status, "createdAt", "updatedAt", "deletedAt") VALUES (gen_random_uuid(), :code, :name, :description, :domain, :action, :scope, :status, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL) ON CONFLICT (code) DO NOTHING', { replacements: { code: permission.code, name: permission.name, description: permission.description ?? null, domain: permission.domain, action: permission.action, scope: permission.scope, status: permission.status } });
  }

  await queryInterface.createTable('notifications', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    recipient_user_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'users', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    targeted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    type: { type: DataTypes.STRING(60), allowNull: false },
    category: { type: DataTypes.STRING(30), allowNull: false },
    severity: { type: DataTypes.STRING(20), allowNull: false },
    title: { type: DataTypes.STRING(200), allowNull: false },
    message: { type: DataTypes.STRING(2000), allowNull: false },
    status: { type: DataTypes.ENUM('ACTIVE', 'REVOKED'), allowNull: false, defaultValue: 'ACTIVE' },
    expires_at: { type: DataTypes.DATE, allowNull: true },
    action_url: { type: DataTypes.STRING(500), allowNull: true },
    metadata: { type: DataTypes.JSONB, allowNull: true },
    created_by_user_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addIndex('notifications', ['restaurant_id', 'created_at', 'id'], { name: 'notifications_restaurant_feed_idx' });
  await queryInterface.sequelize.query('CREATE INDEX notifications_direct_feed_idx ON notifications (restaurant_id, recipient_user_id, created_at DESC, id DESC) WHERE recipient_user_id IS NOT NULL AND status = \'ACTIVE\';');
  await queryInterface.sequelize.query('CREATE INDEX notifications_outlet_feed_idx ON notifications (restaurant_id, outlet_id, created_at DESC, id DESC) WHERE outlet_id IS NOT NULL AND recipient_user_id IS NULL AND status = \'ACTIVE\';');
  await queryInterface.sequelize.query('CREATE INDEX notifications_restaurant_wide_feed_idx ON notifications (restaurant_id, created_at DESC, id DESC) WHERE outlet_id IS NULL AND recipient_user_id IS NULL AND status = \'ACTIVE\';');
  await queryInterface.sequelize.query('CREATE INDEX notifications_expiration_idx ON notifications (restaurant_id, expires_at) WHERE expires_at IS NOT NULL;');

  await queryInterface.createTable('notification_recipients', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    notification_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'notifications', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'CASCADE' },
    notification_restaurant_id: { type: DataTypes.UUID, allowNull: false },
    user_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    status: { type: DataTypes.ENUM('UNREAD', 'READ', 'DISMISSED'), allowNull: false, defaultValue: 'UNREAD' },
    read_at: { type: DataTypes.DATE, allowNull: true },
    dismissed_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('notification_recipients', { fields: ['notification_id', 'user_id'], type: 'unique', name: 'notification_recipients_notification_user_unique' });
  await queryInterface.addIndex('notification_recipients', ['user_id', 'status', 'updated_at'], { name: 'notification_recipients_user_state_idx' });

  await queryInterface.createTable('notification_idempotency_keys', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    actor_user_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    idempotency_key: { type: DataTypes.STRING(120), allowNull: false },
    payload_hash: { type: DataTypes.STRING(64), allowNull: false },
    notification_ids: { type: DataTypes.JSONB, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('notification_idempotency_keys', { fields: ['restaurant_id', 'idempotency_key'], type: 'unique', name: 'notification_idempotency_restaurant_key_unique' });

  await queryInterface.addConstraint('notifications', { fields: ['id', 'restaurant_id'], type: 'unique', name: 'notifications_id_restaurant_unique' });
  await queryInterface.sequelize.query('ALTER TABLE notification_recipients ADD CONSTRAINT notification_recipients_notification_restaurant_fk FOREIGN KEY (notification_id, notification_restaurant_id) REFERENCES notifications(id, restaurant_id) ON UPDATE RESTRICT ON DELETE CASCADE;');
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('notification_idempotency_keys');
  await queryInterface.dropTable('notification_recipients');
  await queryInterface.dropTable('notifications');
  await queryInterface.sequelize.query("DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE domain = 'notifications');");
  await queryInterface.bulkDelete('permissions', { domain: 'notifications' });
}
