import { DataTypes, QueryInterface, Sequelize } from 'sequelize';
import { foundationalPermissions } from '../../domain/capabilities';

type FoundationalPermission = (typeof foundationalPermissions)[number];

const statusField = { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' };
const userStatusField = { type: DataTypes.ENUM('ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' };
const scopeField = { type: DataTypes.ENUM('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'), allowNull: false };
const lifecycleFields = {
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  deletedAt: { type: DataTypes.DATE, allowNull: true },
};

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('users', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    email: { type: DataTypes.STRING(255), allowNull: false },
    first_name: { type: DataTypes.STRING(120), allowNull: false },
    last_name: { type: DataTypes.STRING(120), allowNull: false },
    display_name: { type: DataTypes.STRING(250), allowNull: true },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    status: userStatusField,
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('users', {
    fields: ['organization_id', 'email'],
    type: 'unique',
    name: 'users_email_unique',
  });
  await queryInterface.addIndex('users', ['organization_id'], { name: 'users_organization_id_idx' });
  await queryInterface.addIndex('users', ['email'], { name: 'users_email_idx' });
  await queryInterface.addIndex('users', ['status'], { name: 'users_status_idx' });

  await queryInterface.createTable('roles', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    status: statusField,
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('roles', {
    fields: ['organization_id', 'code'],
    type: 'unique',
    name: 'roles_org_code_unique',
  });
  await queryInterface.addIndex('roles', ['organization_id'], { name: 'roles_organization_id_idx' });
  await queryInterface.addIndex('roles', ['code'], { name: 'roles_code_idx' });
  await queryInterface.addIndex('roles', ['status'], { name: 'roles_status_idx' });

  await queryInterface.createTable('permissions', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    code: { type: DataTypes.STRING(120), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    domain: { type: DataTypes.STRING(80), allowNull: false },
    action: { type: DataTypes.STRING(80), allowNull: false },
    scope: scopeField,
    status: statusField,
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('permissions', {
    fields: ['code'],
    type: 'unique',
    name: 'permissions_code_unique',
  });
  await queryInterface.addIndex('permissions', ['domain'], { name: 'permissions_domain_idx' });
  await queryInterface.addIndex('permissions', ['action'], { name: 'permissions_action_idx' });
  await queryInterface.addIndex('permissions', ['scope'], { name: 'permissions_scope_idx' });

  await queryInterface.bulkInsert('permissions', foundationalPermissions.map((permission: FoundationalPermission) => ({
    id: Sequelize.literal('gen_random_uuid()'),
    code: permission.code,
    name: permission.name,
    description: permission.description ?? null,
    domain: permission.domain,
    action: permission.action,
    scope: permission.scope,
    status: permission.status,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  })));

  await queryInterface.createTable('user_role_assignments', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    user_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    role_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'roles', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    scope_type: scopeField,
    scope_id: { type: DataTypes.UUID, allowNull: false },
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('user_role_assignments', {
    fields: ['user_id', 'role_id', 'scope_type', 'scope_id'],
    type: 'unique',
    name: 'user_role_assignments_unique',
  });
  await queryInterface.addIndex('user_role_assignments', ['user_id'], { name: 'user_role_assignments_user_id_idx' });
  await queryInterface.addIndex('user_role_assignments', ['role_id'], { name: 'user_role_assignments_role_id_idx' });

  await queryInterface.createTable('role_permissions', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    role_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'roles', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    permission_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'permissions', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('role_permissions', {
    fields: ['role_id', 'permission_id'],
    type: 'unique',
    name: 'role_permissions_unique',
  });
  await queryInterface.addIndex('role_permissions', ['role_id'], { name: 'role_permissions_role_id_idx' });
  await queryInterface.addIndex('role_permissions', ['permission_id'], { name: 'role_permissions_permission_id_idx' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('role_permissions');
  await queryInterface.dropTable('user_role_assignments');
  await queryInterface.dropTable('permissions');
  await queryInterface.dropTable('roles');
  await queryInterface.dropTable('users');
}
