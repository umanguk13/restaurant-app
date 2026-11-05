import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const lifecycleFields = {
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
};

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('online_ordering_channels', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    channel_type: { type: DataTypes.ENUM('ONLINE', 'QR'), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
    public_slug: { type: DataTypes.STRING(120), allowNull: false },
    configuration: { type: DataTypes.JSONB, allowNull: true },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('online_ordering_channels', ['restaurant_id'], { name: 'online_ordering_channels_restaurant_id_idx' });
  await queryInterface.addIndex('online_ordering_channels', ['outlet_id'], { name: 'online_ordering_channels_outlet_id_idx' });
  await queryInterface.addIndex('online_ordering_channels', ['status'], { name: 'online_ordering_channels_status_idx' });
  await queryInterface.addConstraint('online_ordering_channels', { fields: ['restaurant_id', 'outlet_id', 'channel_type', 'code'], type: 'unique', name: 'online_ordering_channels_code_unique' });
  await queryInterface.addConstraint('online_ordering_channels', { fields: ['public_slug'], type: 'unique', name: 'online_ordering_channels_public_slug_unique' });

  await queryInterface.createTable('ordering_tables', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    table_code: { type: DataTypes.STRING(80), allowNull: false },
    display_name: { type: DataTypes.STRING(200), allowNull: false },
    seat_capacity: { type: DataTypes.INTEGER, allowNull: true },
    status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
    qr_token: { type: DataTypes.STRING(120), allowNull: false },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('ordering_tables', ['restaurant_id'], { name: 'ordering_tables_restaurant_id_idx' });
  await queryInterface.addIndex('ordering_tables', ['outlet_id'], { name: 'ordering_tables_outlet_id_idx' });
  await queryInterface.addIndex('ordering_tables', ['status'], { name: 'ordering_tables_status_idx' });
  await queryInterface.addConstraint('ordering_tables', { fields: ['restaurant_id', 'outlet_id', 'table_code'], type: 'unique', name: 'ordering_tables_code_unique' });
  await queryInterface.addConstraint('ordering_tables', { fields: ['qr_token'], type: 'unique', name: 'ordering_tables_qr_token_unique' });

  await queryInterface.createTable('ordering_sessions', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    channel_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'online_ordering_channels', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    table_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'ordering_tables', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    session_token: { type: DataTypes.STRING(120), allowNull: false },
    status: { type: DataTypes.ENUM('ACTIVE', 'CLOSED', 'EXPIRED'), allowNull: false, defaultValue: 'ACTIVE' },
    guest_name: { type: DataTypes.STRING(200), allowNull: true },
    guest_phone: { type: DataTypes.STRING(30), allowNull: true },
    party_size: { type: DataTypes.INTEGER, allowNull: true },
    expires_at: { type: DataTypes.DATE, allowNull: true },
    closed_at: { type: DataTypes.DATE, allowNull: true },
    metadata: { type: DataTypes.JSONB, allowNull: true },
    ...lifecycleFields,
  });
  await queryInterface.addIndex('ordering_sessions', ['restaurant_id'], { name: 'ordering_sessions_restaurant_id_idx' });
  await queryInterface.addIndex('ordering_sessions', ['outlet_id'], { name: 'ordering_sessions_outlet_id_idx' });
  await queryInterface.addIndex('ordering_sessions', ['channel_id'], { name: 'ordering_sessions_channel_id_idx' });
  await queryInterface.addIndex('ordering_sessions', ['table_id'], { name: 'ordering_sessions_table_id_idx' });
  await queryInterface.addIndex('ordering_sessions', ['status'], { name: 'ordering_sessions_status_idx' });
  await queryInterface.addIndex('ordering_sessions', ['expires_at'], { name: 'ordering_sessions_expires_at_idx' });
  await queryInterface.addConstraint('ordering_sessions', { fields: ['session_token'], type: 'unique', name: 'ordering_sessions_token_unique' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('ordering_sessions');
  await queryInterface.dropTable('ordering_tables');
  await queryInterface.dropTable('online_ordering_channels');
}
