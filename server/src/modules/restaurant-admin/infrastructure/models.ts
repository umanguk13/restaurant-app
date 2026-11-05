import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class RestaurantSettingsModel extends Model<InferAttributes<RestaurantSettingsModel>, InferCreationAttributes<RestaurantSettingsModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare displayName: string | null;
  declare legalName: string | null;
  declare description: string | null;
  declare logoUrl: string | null;
  declare website: string | null;
  declare email: string | null;
  declare phone: string | null;
  declare supportEmail: string | null;
  declare currency: string;
  declare timezone: string;
  declare locale: string;
  declare dateFormat: string | null;
  declare timeFormat: string | null;
  declare taxRegistrationNumber: string | null;
  declare businessRegistrationNumber: string | null;
  declare address: Record<string, unknown> | null;
  declare businessHours: Record<string, unknown> | null;
  declare serviceConfiguration: Record<string, unknown> | null;
  declare receiptConfiguration: Record<string, unknown> | null;
  declare orderNumberConfiguration: Record<string, unknown> | null;
  declare kitchenConfiguration: Record<string, unknown> | null;
  declare onlineOrderingConfiguration: Record<string, unknown> | null;
  declare qrConfiguration: Record<string, unknown> | null;
  declare taxConfiguration: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class OutletSettingsModel extends Model<InferAttributes<OutletSettingsModel>, InferCreationAttributes<OutletSettingsModel>> {
  declare id: CreationOptional<string>;
  declare outletId: string;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare displayName: string | null;
  declare code: string | null;
  declare phone: string | null;
  declare email: string | null;
  declare description: string | null;
  declare currency: string;
  declare timezone: string;
  declare openingTime: string | null;
  declare closingTime: string | null;
  declare capacity: number | null;
  declare defaultPreparationTime: number | null;
  declare receiptHeader: string | null;
  declare receiptFooter: string | null;
  declare address: Record<string, unknown> | null;
  declare businessHours: Record<string, unknown> | null;
  declare serviceConfiguration: Record<string, unknown> | null;
  declare receiptConfiguration: Record<string, unknown> | null;
  declare orderNumberConfiguration: Record<string, unknown> | null;
  declare kitchenConfiguration: Record<string, unknown> | null;
  declare qrConfiguration: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class NotificationSettingsModel extends Model<InferAttributes<NotificationSettingsModel>, InferCreationAttributes<NotificationSettingsModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare emailEnabled: boolean;
  declare smsEnabled: boolean;
  declare whatsappEnabled: boolean;
  declare pushEnabled: boolean;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export function initRestaurantAdminModels(sequelize: Sequelize): void {
  RestaurantSettingsModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      displayName: { type: DataTypes.STRING(200), allowNull: true, field: 'display_name' },
      legalName: { type: DataTypes.STRING(250), allowNull: true, field: 'legal_name' },
      description: { type: DataTypes.STRING(500), allowNull: true },
      logoUrl: { type: DataTypes.STRING(500), allowNull: true, field: 'logo_url' },
      website: { type: DataTypes.STRING(250), allowNull: true },
      email: { type: DataTypes.STRING(200), allowNull: true },
      phone: { type: DataTypes.STRING(30), allowNull: true },
      supportEmail: { type: DataTypes.STRING(200), allowNull: true, field: 'support_email' },
      currency: { type: DataTypes.STRING(10), allowNull: false },
      timezone: { type: DataTypes.STRING(80), allowNull: false },
      locale: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en-IN' },
      dateFormat: { type: DataTypes.STRING(40), allowNull: true, field: 'date_format' },
      timeFormat: { type: DataTypes.STRING(10), allowNull: true, field: 'time_format' },
      taxRegistrationNumber: { type: DataTypes.STRING(80), allowNull: true, field: 'tax_registration_number' },
      businessRegistrationNumber: { type: DataTypes.STRING(80), allowNull: true, field: 'business_registration_number' },
      address: { type: DataTypes.JSONB, allowNull: true },
      businessHours: { type: DataTypes.JSONB, allowNull: true, field: 'business_hours' },
      serviceConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'service_configuration' },
      receiptConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'receipt_configuration' },
      orderNumberConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'order_number_configuration' },
      kitchenConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'kitchen_configuration' },
      onlineOrderingConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'online_ordering_configuration' },
      qrConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'qr_configuration' },
      taxConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'tax_configuration' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'restaurant_settings',
      modelName: 'RestaurantSettings',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'restaurant_settings_restaurant_id_unique', unique: true, fields: ['restaurant_id'] },
        { name: 'restaurant_settings_status_idx', fields: ['status'] },
      ],
    },
  );

  OutletSettingsModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      displayName: { type: DataTypes.STRING(200), allowNull: true, field: 'display_name' },
      code: { type: DataTypes.STRING(80), allowNull: true },
      phone: { type: DataTypes.STRING(30), allowNull: true },
      email: { type: DataTypes.STRING(200), allowNull: true },
      description: { type: DataTypes.STRING(500), allowNull: true },
      currency: { type: DataTypes.STRING(10), allowNull: false },
      timezone: { type: DataTypes.STRING(80), allowNull: false },
      openingTime: { type: DataTypes.STRING(10), allowNull: true, field: 'opening_time' },
      closingTime: { type: DataTypes.STRING(10), allowNull: true, field: 'closing_time' },
      capacity: { type: DataTypes.INTEGER, allowNull: true },
      defaultPreparationTime: { type: DataTypes.INTEGER, allowNull: true, field: 'default_preparation_time' },
      receiptHeader: { type: DataTypes.STRING(250), allowNull: true, field: 'receipt_header' },
      receiptFooter: { type: DataTypes.STRING(250), allowNull: true, field: 'receipt_footer' },
      address: { type: DataTypes.JSONB, allowNull: true },
      businessHours: { type: DataTypes.JSONB, allowNull: true, field: 'business_hours' },
      serviceConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'service_configuration' },
      receiptConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'receipt_configuration' },
      orderNumberConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'order_number_configuration' },
      kitchenConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'kitchen_configuration' },
      qrConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'qr_configuration' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'outlet_settings',
      modelName: 'OutletSettings',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'outlet_settings_outlet_id_unique', unique: true, fields: ['outlet_id'] },
        { name: 'outlet_settings_status_idx', fields: ['status'] },
      ],
    },
  );

  NotificationSettingsModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      emailEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'email_enabled' },
      smsEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'sms_enabled' },
      whatsappEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'whatsapp_enabled' },
      pushEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'push_enabled' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'notification_settings',
      modelName: 'NotificationSettings',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'notification_settings_restaurant_id_unique', unique: true, fields: ['restaurant_id'] },
        { name: 'notification_settings_status_idx', fields: ['status'] },
      ],
    },
  );

  RestaurantSettingsModel.belongsTo(sequelize.models.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OutletSettingsModel.belongsTo(sequelize.models.Outlet, { foreignKey: 'outletId', as: 'outlet', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  NotificationSettingsModel.belongsTo(sequelize.models.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
}