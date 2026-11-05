import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class OnlineOrderingChannelModel extends Model<InferAttributes<OnlineOrderingChannelModel>, InferCreationAttributes<OnlineOrderingChannelModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare outletId: string | null;
  declare channelType: 'ONLINE' | 'QR';
  declare code: string;
  declare name: string;
  declare description: string | null;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare publicSlug: string;
  declare configuration: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class OrderingTableModel extends Model<InferAttributes<OrderingTableModel>, InferCreationAttributes<OrderingTableModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare outletId: string | null;
  declare tableCode: string;
  declare displayName: string;
  declare seatCapacity: number | null;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare qrToken: string;
  declare notes: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class OrderingSessionModel extends Model<InferAttributes<OrderingSessionModel>, InferCreationAttributes<OrderingSessionModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare outletId: string | null;
  declare channelId: string;
  declare tableId: string | null;
  declare sessionToken: string;
  declare status: 'ACTIVE' | 'CLOSED' | 'EXPIRED';
  declare guestName: string | null;
  declare guestPhone: string | null;
  declare partySize: number | null;
  declare expiresAt: Date | null;
  declare closedAt: Date | null;
  declare metadata: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initOnlineOrderingModels(sequelize: Sequelize): void {
  OnlineOrderingChannelModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
      outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
      channelType: { type: DataTypes.ENUM('ONLINE', 'QR'), allowNull: false, field: 'channel_type' },
      code: { type: DataTypes.STRING(80), allowNull: false },
      name: { type: DataTypes.STRING(200), allowNull: false },
      description: { type: DataTypes.STRING(500), allowNull: true },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      publicSlug: { type: DataTypes.STRING(120), allowNull: false, field: 'public_slug' },
      configuration: { type: DataTypes.JSONB, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      tableName: 'online_ordering_channels',
      modelName: 'OnlineOrderingChannel',
      timestamps: true,
      paranoid: false,
      indexes: [
        { name: 'online_ordering_channels_restaurant_id_idx', fields: ['restaurant_id'] },
        { name: 'online_ordering_channels_outlet_id_idx', fields: ['outlet_id'] },
        { name: 'online_ordering_channels_code_unique', unique: true, fields: ['restaurant_id', 'outlet_id', 'channel_type', 'code'] },
        { name: 'online_ordering_channels_public_slug_unique', unique: true, fields: ['public_slug'] },
        { name: 'online_ordering_channels_status_idx', fields: ['status'] },
      ],
    },
  );

  OrderingTableModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
      outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
      tableCode: { type: DataTypes.STRING(80), allowNull: false, field: 'table_code' },
      displayName: { type: DataTypes.STRING(200), allowNull: false, field: 'display_name' },
      seatCapacity: { type: DataTypes.INTEGER, allowNull: true, field: 'seat_capacity' },
      status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
      qrToken: { type: DataTypes.STRING(120), allowNull: false, field: 'qr_token' },
      notes: { type: DataTypes.STRING(500), allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      tableName: 'ordering_tables',
      modelName: 'OrderingTable',
      timestamps: true,
      paranoid: false,
      indexes: [
        { name: 'ordering_tables_restaurant_id_idx', fields: ['restaurant_id'] },
        { name: 'ordering_tables_outlet_id_idx', fields: ['outlet_id'] },
        { name: 'ordering_tables_code_unique', unique: true, fields: ['restaurant_id', 'outlet_id', 'table_code'] },
        { name: 'ordering_tables_qr_token_unique', unique: true, fields: ['qr_token'] },
        { name: 'ordering_tables_status_idx', fields: ['status'] },
      ],
    },
  );

  OrderingSessionModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
      outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
      channelId: { type: DataTypes.UUID, allowNull: false, field: 'channel_id' },
      tableId: { type: DataTypes.UUID, allowNull: true, field: 'table_id' },
      sessionToken: { type: DataTypes.STRING(120), allowNull: false, field: 'session_token' },
      status: { type: DataTypes.ENUM('ACTIVE', 'CLOSED', 'EXPIRED'), allowNull: false, defaultValue: 'ACTIVE' },
      guestName: { type: DataTypes.STRING(200), allowNull: true, field: 'guest_name' },
      guestPhone: { type: DataTypes.STRING(30), allowNull: true, field: 'guest_phone' },
      partySize: { type: DataTypes.INTEGER, allowNull: true, field: 'party_size' },
      expiresAt: { type: DataTypes.DATE, allowNull: true, field: 'expires_at' },
      closedAt: { type: DataTypes.DATE, allowNull: true, field: 'closed_at' },
      metadata: { type: DataTypes.JSONB, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      tableName: 'ordering_sessions',
      modelName: 'OrderingSession',
      timestamps: true,
      paranoid: false,
      indexes: [
        { name: 'ordering_sessions_restaurant_id_idx', fields: ['restaurant_id'] },
        { name: 'ordering_sessions_outlet_id_idx', fields: ['outlet_id'] },
        { name: 'ordering_sessions_channel_id_idx', fields: ['channel_id'] },
        { name: 'ordering_sessions_table_id_idx', fields: ['table_id'] },
        { name: 'ordering_sessions_token_unique', unique: true, fields: ['session_token'] },
        { name: 'ordering_sessions_status_idx', fields: ['status'] },
      ],
    },
  );

  OnlineOrderingChannelModel.belongsTo(sequelize.models.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OnlineOrderingChannelModel.belongsTo(sequelize.models.Outlet, { foreignKey: 'outletId', as: 'outlet', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderingTableModel.belongsTo(sequelize.models.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderingTableModel.belongsTo(sequelize.models.Outlet, { foreignKey: 'outletId', as: 'outlet', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderingSessionModel.belongsTo(OnlineOrderingChannelModel, { foreignKey: 'channelId', as: 'channel', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderingSessionModel.belongsTo(OrderingTableModel, { foreignKey: 'tableId', as: 'table', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderingSessionModel.belongsTo(sequelize.models.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  OrderingSessionModel.belongsTo(sequelize.models.Outlet, { foreignKey: 'outletId', as: 'outlet', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
}
