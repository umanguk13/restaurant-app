import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class OrganizationModel extends Model<InferAttributes<OrganizationModel>, InferCreationAttributes<OrganizationModel>> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare code: string;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class WorkspaceModel extends Model<InferAttributes<WorkspaceModel>, InferCreationAttributes<WorkspaceModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare name: string;
  declare code: string;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class RestaurantModel extends Model<InferAttributes<RestaurantModel>, InferCreationAttributes<RestaurantModel>> {
  declare id: CreationOptional<string>;
  declare workspaceId: string;
  declare name: string;
  declare code: string;
  declare legalName: string | null;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare timezone: string;
  declare currency: string;
  declare locale: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class OutletModel extends Model<InferAttributes<OutletModel>, InferCreationAttributes<OutletModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare name: string;
  declare code: string;
  declare addressLine1: string;
  declare addressLine2: string | null;
  declare city: string;
  declare state: string | null;
  declare country: string;
  declare postalCode: string | null;
  declare phone: string | null;
  declare email: string | null;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare timezone: string;
  declare currency: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export function initTenancyModels(sequelize: Sequelize): void {
  OrganizationModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      name: { type: DataTypes.STRING(200), allowNull: false },
      code: { type: DataTypes.STRING(80), allowNull: false },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'organizations',
      modelName: 'Organization',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'organizations_code_unique', unique: true, fields: ['code'] },
        { name: 'organizations_status_idx', fields: ['status'] },
      ],
    },
  );

  WorkspaceModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
      name: { type: DataTypes.STRING(200), allowNull: false },
      code: { type: DataTypes.STRING(80), allowNull: false },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'workspaces',
      modelName: 'Workspace',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'workspaces_organization_id_idx', fields: ['organization_id'] },
        { name: 'workspaces_org_code_unique', unique: true, fields: ['organization_id', 'code'] },
        { name: 'workspaces_status_idx', fields: ['status'] },
      ],
    },
  );

  RestaurantModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
      name: { type: DataTypes.STRING(200), allowNull: false },
      code: { type: DataTypes.STRING(80), allowNull: false },
      legalName: { type: DataTypes.STRING(250), allowNull: true, field: 'legal_name' },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      timezone: { type: DataTypes.STRING(80), allowNull: false },
      currency: { type: DataTypes.STRING(10), allowNull: false },
      locale: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en-IN' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'restaurants',
      modelName: 'Restaurant',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'restaurants_workspace_id_idx', fields: ['workspace_id'] },
        { name: 'restaurants_workspace_code_unique', unique: true, fields: ['workspace_id', 'code'] },
        { name: 'restaurants_status_idx', fields: ['status'] },
      ],
    },
  );

  OutletModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
      name: { type: DataTypes.STRING(200), allowNull: false },
      code: { type: DataTypes.STRING(80), allowNull: false },
      addressLine1: { type: DataTypes.STRING(250), allowNull: false, field: 'address_line1' },
      addressLine2: { type: DataTypes.STRING(250), allowNull: true, field: 'address_line2' },
      city: { type: DataTypes.STRING(120), allowNull: false },
      state: { type: DataTypes.STRING(120), allowNull: true },
      country: { type: DataTypes.STRING(120), allowNull: false },
      postalCode: { type: DataTypes.STRING(20), allowNull: true, field: 'postal_code' },
      phone: { type: DataTypes.STRING(30), allowNull: true },
      email: { type: DataTypes.STRING(200), allowNull: true },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      timezone: { type: DataTypes.STRING(80), allowNull: false },
      currency: { type: DataTypes.STRING(10), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'outlets',
      modelName: 'Outlet',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'outlets_restaurant_id_idx', fields: ['restaurant_id'] },
        { name: 'outlets_restaurant_code_unique', unique: true, fields: ['restaurant_id', 'code'] },
        { name: 'outlets_status_idx', fields: ['status'] },
      ],
    },
  );

  OrganizationModel.hasMany(WorkspaceModel, { foreignKey: 'organizationId', as: 'workspaces', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  WorkspaceModel.belongsTo(OrganizationModel, { foreignKey: 'organizationId', as: 'organization', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  WorkspaceModel.hasMany(RestaurantModel, { foreignKey: 'workspaceId', as: 'restaurants', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  RestaurantModel.belongsTo(WorkspaceModel, { foreignKey: 'workspaceId', as: 'workspace', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  RestaurantModel.hasMany(OutletModel, { foreignKey: 'restaurantId', as: 'outlets', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OutletModel.belongsTo(RestaurantModel, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
}
