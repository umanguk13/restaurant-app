import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';
import { SettingsScopeType } from '../domain/entities';

export class ScopedSettingModel extends Model<InferAttributes<ScopedSettingModel>, InferCreationAttributes<ScopedSettingModel>> {
  declare id: CreationOptional<string>;
  declare scopeType: SettingsScopeType;
  declare scopeId: string;
  declare organizationId: string;
  declare workspaceId: string | null;
  declare restaurantId: string | null;
  declare outletId: string | null;
  declare key: string;
  declare value: boolean;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initSettingsModels(sequelize: Sequelize): void {
  ScopedSettingModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      scopeType: { type: DataTypes.STRING(20), allowNull: false, field: 'scope_type' },
      scopeId: { type: DataTypes.UUID, allowNull: false, field: 'scope_id' },
      organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
      workspaceId: { type: DataTypes.UUID, allowNull: true, field: 'workspace_id' },
      restaurantId: { type: DataTypes.UUID, allowNull: true, field: 'restaurant_id' },
      outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
      key: { type: DataTypes.STRING(120), allowNull: false },
      value: { type: DataTypes.BOOLEAN, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      tableName: 'scoped_settings',
      modelName: 'ScopedSetting',
      timestamps: true,
      indexes: [
        { name: 'scoped_settings_scope_key_unique', unique: true, fields: ['scope_type', 'scope_id', 'key'] },
        { name: 'scoped_settings_organization_id_idx', fields: ['organization_id'] },
        { name: 'scoped_settings_workspace_id_idx', fields: ['workspace_id'] },
        { name: 'scoped_settings_restaurant_id_idx', fields: ['restaurant_id'] },
        { name: 'scoped_settings_outlet_id_idx', fields: ['outlet_id'] },
      ],
    },
  );
}
