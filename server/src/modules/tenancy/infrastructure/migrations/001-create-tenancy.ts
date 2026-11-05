import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const organizationStatus = { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' };
const lifecycleFields = {
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  deletedAt: { type: DataTypes.DATE, allowNull: true },
};

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');

  await queryInterface.createTable('organizations', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
    status: organizationStatus,
    ...lifecycleFields,
  });

  await queryInterface.createTable('workspaces', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    status: organizationStatus,
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('workspaces', {
    fields: ['organization_id', 'code'],
    type: 'unique',
    name: 'workspaces_org_code_unique',
  });
  await queryInterface.addIndex('workspaces', ['organization_id'], { name: 'workspaces_organization_id_idx' });
  await queryInterface.addIndex('workspaces', ['status'], { name: 'workspaces_status_idx' });

  await queryInterface.createTable('restaurants', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    legal_name: { type: DataTypes.STRING(250), allowNull: true },
    status: organizationStatus,
    timezone: { type: DataTypes.STRING(80), allowNull: false },
    currency: { type: DataTypes.STRING(10), allowNull: false },
    locale: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en-IN' },
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('restaurants', {
    fields: ['workspace_id', 'code'],
    type: 'unique',
    name: 'restaurants_workspace_code_unique',
  });
  await queryInterface.addIndex('restaurants', ['workspace_id'], { name: 'restaurants_workspace_id_idx' });
  await queryInterface.addIndex('restaurants', ['status'], { name: 'restaurants_status_idx' });

  await queryInterface.createTable('outlets', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    address_line1: { type: DataTypes.STRING(250), allowNull: false },
    address_line2: { type: DataTypes.STRING(250), allowNull: true },
    city: { type: DataTypes.STRING(120), allowNull: false },
    state: { type: DataTypes.STRING(120), allowNull: true },
    country: { type: DataTypes.STRING(120), allowNull: false },
    postal_code: { type: DataTypes.STRING(20), allowNull: true },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    email: { type: DataTypes.STRING(200), allowNull: true },
    status: organizationStatus,
    timezone: { type: DataTypes.STRING(80), allowNull: false },
    currency: { type: DataTypes.STRING(10), allowNull: false },
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('outlets', {
    fields: ['restaurant_id', 'code'],
    type: 'unique',
    name: 'outlets_restaurant_code_unique',
  });
  await queryInterface.addIndex('outlets', ['restaurant_id'], { name: 'outlets_restaurant_id_idx' });
  await queryInterface.addIndex('outlets', ['status'], { name: 'outlets_status_idx' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('outlets');
  await queryInterface.dropTable('restaurants');
  await queryInterface.dropTable('workspaces');
  await queryInterface.dropTable('organizations');
}
