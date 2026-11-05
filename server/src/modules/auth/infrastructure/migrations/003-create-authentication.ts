import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const sessionStatus = { type: DataTypes.ENUM('ACTIVE', 'REVOKED', 'EXPIRED'), allowNull: false, defaultValue: 'ACTIVE' };
const lifecycleFields = {
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  deletedAt: { type: DataTypes.DATE, allowNull: true },
};

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn('users', 'password_hash', {
    type: DataTypes.STRING(255),
    allowNull: true,
  });

  await queryInterface.createTable('sessions', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    user_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    refresh_token_hash: { type: DataTypes.STRING(255), allowNull: false },
    status: sessionStatus,
    expires_at: { type: DataTypes.DATE, allowNull: false },
    last_used_at: { type: DataTypes.DATE, allowNull: true },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
    revoked_reason: { type: DataTypes.STRING(255), allowNull: true },
    created_by_ip: { type: DataTypes.STRING(64), allowNull: true },
    user_agent: { type: DataTypes.STRING(255), allowNull: true },
    ...lifecycleFields,
  });

  await queryInterface.addIndex('sessions', ['user_id'], { name: 'sessions_user_id_idx' });
  await queryInterface.addIndex('sessions', ['status'], { name: 'sessions_status_idx' });
  await queryInterface.addIndex('sessions', ['expires_at'], { name: 'sessions_expires_at_idx' });
  await queryInterface.addIndex('sessions', ['refresh_token_hash'], { name: 'sessions_refresh_token_hash_idx' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeColumn('users', 'password_hash');
  await queryInterface.dropTable('sessions');
}
