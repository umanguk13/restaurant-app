import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';
import { UserModel } from '../../access/infrastructure/models';

export class SessionModel extends Model<InferAttributes<SessionModel>, InferCreationAttributes<SessionModel>> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare organizationId: string;
  declare refreshTokenHash: string;
  declare status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
  declare expiresAt: Date;
  declare lastUsedAt: CreationOptional<Date | null>;
  declare revokedAt: CreationOptional<Date | null>;
  declare revokedReason: CreationOptional<string | null>;
  declare createdByIp: CreationOptional<string | null>;
  declare userAgent: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export function initAuthModels(sequelize: Sequelize): void {
  SessionModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
      organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
      refreshTokenHash: { type: DataTypes.STRING(255), allowNull: false, field: 'refresh_token_hash' },
      status: { type: DataTypes.ENUM('ACTIVE', 'REVOKED', 'EXPIRED'), allowNull: false, defaultValue: 'ACTIVE' },
      expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
      lastUsedAt: { type: DataTypes.DATE, allowNull: true, field: 'last_used_at' },
      revokedAt: { type: DataTypes.DATE, allowNull: true, field: 'revoked_at' },
      revokedReason: { type: DataTypes.STRING(255), allowNull: true, field: 'revoked_reason' },
      createdByIp: { type: DataTypes.STRING(64), allowNull: true, field: 'created_by_ip' },
      userAgent: { type: DataTypes.STRING(255), allowNull: true, field: 'user_agent' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'sessions',
      modelName: 'Session',
      timestamps: true,
      paranoid: true,
      indexes: [
        { name: 'sessions_user_id_idx', fields: ['user_id'] },
        { name: 'sessions_status_idx', fields: ['status'] },
        { name: 'sessions_expires_at_idx', fields: ['expires_at'] },
        { name: 'sessions_refresh_token_hash_idx', fields: ['refresh_token_hash'] },
      ],
    },
  );

  SessionModel.belongsTo(UserModel, { foreignKey: 'userId', as: 'user' });
  UserModel.hasMany(SessionModel, { foreignKey: 'userId', as: 'sessions' });
}
