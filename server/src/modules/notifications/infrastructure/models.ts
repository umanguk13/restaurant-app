import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class NotificationModel extends Model<InferAttributes<NotificationModel>, InferCreationAttributes<NotificationModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string;
  declare restaurantId: string;
  declare outletId: string | null;
  declare recipientUserId: string | null;
  declare targeted: boolean;
  declare type: string;
  declare category: string;
  declare severity: string;
  declare title: string;
  declare message: string;
  declare status: 'ACTIVE' | 'REVOKED';
  declare expiresAt: Date | null;
  declare actionUrl: string | null;
  declare metadata: Record<string, unknown> | null;
  declare createdByUserId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class NotificationRecipientModel extends Model<InferAttributes<NotificationRecipientModel>, InferCreationAttributes<NotificationRecipientModel>> {
  declare id: CreationOptional<string>;
  declare notificationId: string;
  declare notificationRestaurantId: string;
  declare userId: string;
  declare status: 'UNREAD' | 'READ' | 'DISMISSED';
  declare readAt: Date | null;
  declare dismissedAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class NotificationIdempotencyModel extends Model<InferAttributes<NotificationIdempotencyModel>, InferCreationAttributes<NotificationIdempotencyModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare restaurantId: string;
  declare actorUserId: string;
  declare idempotencyKey: string;
  declare payloadHash: string;
  declare notificationIds: string[];
  declare createdAt: CreationOptional<Date>;
}

export function initNotificationsModels(sequelize: Sequelize): void {
  NotificationModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
    recipientUserId: { type: DataTypes.UUID, allowNull: true, field: 'recipient_user_id' },
    targeted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    type: { type: DataTypes.STRING(60), allowNull: false },
    category: { type: DataTypes.STRING(30), allowNull: false },
    severity: { type: DataTypes.STRING(20), allowNull: false },
    title: { type: DataTypes.STRING(200), allowNull: false },
    message: { type: DataTypes.STRING(2000), allowNull: false },
    status: { type: DataTypes.ENUM('ACTIVE', 'REVOKED'), allowNull: false, defaultValue: 'ACTIVE' },
    expiresAt: { type: DataTypes.DATE, allowNull: true, field: 'expires_at' },
    actionUrl: { type: DataTypes.STRING(500), allowNull: true, field: 'action_url' },
    metadata: { type: DataTypes.JSONB, allowNull: true },
    createdByUserId: { type: DataTypes.UUID, allowNull: false, field: 'created_by_user_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  }, { sequelize, tableName: 'notifications', modelName: 'Notification', timestamps: false });

  NotificationRecipientModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    notificationId: { type: DataTypes.UUID, allowNull: false, field: 'notification_id' },
    notificationRestaurantId: { type: DataTypes.UUID, allowNull: false, field: 'notification_restaurant_id' },
    userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
    status: { type: DataTypes.ENUM('UNREAD', 'READ', 'DISMISSED'), allowNull: false, defaultValue: 'UNREAD' },
    readAt: { type: DataTypes.DATE, allowNull: true, field: 'read_at' },
    dismissedAt: { type: DataTypes.DATE, allowNull: true, field: 'dismissed_at' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  }, { sequelize, tableName: 'notification_recipients', modelName: 'NotificationRecipient', timestamps: false });

  NotificationIdempotencyModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    actorUserId: { type: DataTypes.UUID, allowNull: false, field: 'actor_user_id' },
    idempotencyKey: { type: DataTypes.STRING(120), allowNull: false, field: 'idempotency_key' },
    payloadHash: { type: DataTypes.STRING(64), allowNull: false, field: 'payload_hash' },
    notificationIds: { type: DataTypes.JSONB, allowNull: false, field: 'notification_ids' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  }, { sequelize, tableName: 'notification_idempotency_keys', modelName: 'NotificationIdempotencyKey', timestamps: false });
}
