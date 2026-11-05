import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class UserModel extends Model<InferAttributes<UserModel>, InferCreationAttributes<UserModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare email: string;
  declare firstName: string;
  declare lastName: string;
  declare displayName: string | null;
  declare phone: string | null;
  declare passwordHash: string | null;
  declare status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'INACTIVE';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class RoleModel extends Model<InferAttributes<RoleModel>, InferCreationAttributes<RoleModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare name: string;
  declare code: string;
  declare description: string | null;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class PermissionModel extends Model<InferAttributes<PermissionModel>, InferCreationAttributes<PermissionModel>> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare name: string;
  declare description: string | null;
  declare domain: string;
  declare action: string;
  declare scope: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';
  declare status: 'ACTIVE' | 'INACTIVE';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class UserRoleAssignmentModel extends Model<InferAttributes<UserRoleAssignmentModel>, InferCreationAttributes<UserRoleAssignmentModel>> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare roleId: string;
  declare scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';
  declare scopeId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class RolePermissionModel extends Model<InferAttributes<RolePermissionModel>, InferCreationAttributes<RolePermissionModel>> {
  declare id: CreationOptional<string>;
  declare roleId: string;
  declare permissionId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export function initAccessModels(sequelize: Sequelize): void {
  UserModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
      email: { type: DataTypes.STRING(255), allowNull: false },
      firstName: { type: DataTypes.STRING(120), allowNull: false, field: 'first_name' },
      lastName: { type: DataTypes.STRING(120), allowNull: false, field: 'last_name' },
      displayName: { type: DataTypes.STRING(250), allowNull: true, field: 'display_name' },
      phone: { type: DataTypes.STRING(30), allowNull: true },
      passwordHash: { type: DataTypes.STRING(255), allowNull: true, field: 'password_hash' },
      status: { type: DataTypes.ENUM('ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'users',
      modelName: 'User',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'users_organization_id_idx', fields: ['organization_id'] },
        { name: 'users_email_unique', unique: true, fields: ['organization_id', 'email'] },
        { name: 'users_status_idx', fields: ['status'] },
      ],
    },
  );

  RoleModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
      name: { type: DataTypes.STRING(200), allowNull: false },
      code: { type: DataTypes.STRING(80), allowNull: false },
      description: { type: DataTypes.STRING(500), allowNull: true },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'roles',
      modelName: 'Role',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'roles_organization_id_idx', fields: ['organization_id'] },
        { name: 'roles_org_code_unique', unique: true, fields: ['organization_id', 'code'] },
        { name: 'roles_status_idx', fields: ['status'] },
      ],
    },
  );

  PermissionModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      code: { type: DataTypes.STRING(120), allowNull: false },
      name: { type: DataTypes.STRING(200), allowNull: false },
      description: { type: DataTypes.STRING(500), allowNull: true },
      domain: { type: DataTypes.STRING(80), allowNull: false },
      action: { type: DataTypes.STRING(80), allowNull: false },
      scope: { type: DataTypes.ENUM('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'), allowNull: false },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'permissions',
      modelName: 'Permission',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'permissions_code_unique', unique: true, fields: ['code'] },
        { name: 'permissions_domain_idx', fields: ['domain'] },
        { name: 'permissions_action_idx', fields: ['action'] },
        { name: 'permissions_scope_idx', fields: ['scope'] },
      ],
    },
  );

  UserRoleAssignmentModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
      roleId: { type: DataTypes.UUID, allowNull: false, field: 'role_id' },
      scopeType: { type: DataTypes.ENUM('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'), allowNull: false, field: 'scope_type' },
      scopeId: { type: DataTypes.UUID, allowNull: false, field: 'scope_id' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'user_role_assignments',
      modelName: 'UserRoleAssignment',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'user_role_assignments_user_id_idx', fields: ['user_id'] },
        { name: 'user_role_assignments_role_id_idx', fields: ['role_id'] },
        { name: 'user_role_assignments_unique', unique: true, fields: ['user_id', 'role_id', 'scope_type', 'scope_id'] },
      ],
    },
  );

  RolePermissionModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      roleId: { type: DataTypes.UUID, allowNull: false, field: 'role_id' },
      permissionId: { type: DataTypes.UUID, allowNull: false, field: 'permission_id' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'role_permissions',
      modelName: 'RolePermission',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'role_permissions_role_id_idx', fields: ['role_id'] },
        { name: 'role_permissions_permission_id_idx', fields: ['permission_id'] },
        { name: 'role_permissions_unique', unique: true, fields: ['role_id', 'permission_id'] },
      ],
    },
  );

  UserModel.belongsToMany(RoleModel, { through: UserRoleAssignmentModel, foreignKey: 'userId', otherKey: 'roleId', as: 'roles' });
  RoleModel.belongsToMany(UserModel, { through: UserRoleAssignmentModel, foreignKey: 'roleId', otherKey: 'userId', as: 'users' });
  RoleModel.belongsToMany(PermissionModel, { through: RolePermissionModel, foreignKey: 'roleId', otherKey: 'permissionId', as: 'permissions' });
  PermissionModel.belongsToMany(RoleModel, { through: RolePermissionModel, foreignKey: 'permissionId', otherKey: 'roleId', as: 'roles' });
  UserRoleAssignmentModel.belongsTo(UserModel, { foreignKey: 'userId', as: 'user' });
  UserRoleAssignmentModel.belongsTo(RoleModel, { foreignKey: 'roleId', as: 'role' });
  RolePermissionModel.belongsTo(RoleModel, { foreignKey: 'roleId', as: 'role' });
  RolePermissionModel.belongsTo(PermissionModel, { foreignKey: 'permissionId', as: 'permission' });
}
