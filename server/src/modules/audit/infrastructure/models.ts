import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class AuditLogModel extends Model<InferAttributes<AuditLogModel>, InferCreationAttributes<AuditLogModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string | null;
  declare restaurantId: string | null;
  declare outletId: string | null;
  declare actorType: 'USER' | 'SYSTEM' | 'ANONYMOUS';
  declare actorUserId: string | null;
  declare sessionId: string | null;
  declare requestId: string | null;
  declare action: string;
  declare domain: string;
  declare resourceType: string | null;
  declare resourceId: string | null;
  declare scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';
  declare scopeId: string;
  declare status: 'SUCCESS' | 'FAILURE' | 'DENIED';
  declare ipAddress: string | null;
  declare userAgent: string | null;
  declare metadata: Record<string, unknown> | null;
  declare beforeState: Record<string, unknown> | null;
  declare afterState: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initAuditModels(sequelize: Sequelize): void {
  AuditLogModel.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
      workspaceId: { type: DataTypes.UUID, allowNull: true, field: 'workspace_id' },
      restaurantId: { type: DataTypes.UUID, allowNull: true, field: 'restaurant_id' },
      outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
      actorType: { type: DataTypes.ENUM('USER', 'SYSTEM', 'ANONYMOUS'), allowNull: false, field: 'actor_type' },
      actorUserId: { type: DataTypes.UUID, allowNull: true, field: 'actor_user_id' },
      sessionId: { type: DataTypes.UUID, allowNull: true, field: 'session_id' },
      requestId: { type: DataTypes.STRING(120), allowNull: true, field: 'request_id' },
      action: { type: DataTypes.STRING(80), allowNull: false },
      domain: { type: DataTypes.STRING(80), allowNull: false },
      resourceType: { type: DataTypes.STRING(120), allowNull: true, field: 'resource_type' },
      resourceId: { type: DataTypes.UUID, allowNull: true, field: 'resource_id' },
      scopeType: { type: DataTypes.ENUM('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'), allowNull: false, field: 'scope_type' },
      scopeId: { type: DataTypes.UUID, allowNull: false, field: 'scope_id' },
      status: { type: DataTypes.ENUM('SUCCESS', 'FAILURE', 'DENIED'), allowNull: false },
      ipAddress: { type: DataTypes.STRING(64), allowNull: true, field: 'ip_address' },
      userAgent: { type: DataTypes.STRING(500), allowNull: true, field: 'user_agent' },
      metadata: { type: DataTypes.JSONB, allowNull: true },
      beforeState: { type: DataTypes.JSONB, allowNull: true, field: 'before_state' },
      afterState: { type: DataTypes.JSONB, allowNull: true, field: 'after_state' },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      tableName: 'audit_logs',
      modelName: 'AuditLog',
      timestamps: true,
      paranoid: false,
      indexes: [
        { name: 'audit_logs_organization_created_at_idx', fields: ['organization_id', 'created_at'] },
        { name: 'audit_logs_workspace_created_at_idx', fields: ['workspace_id', 'created_at'] },
        { name: 'audit_logs_restaurant_created_at_idx', fields: ['restaurant_id', 'created_at'] },
        { name: 'audit_logs_outlet_created_at_idx', fields: ['outlet_id', 'created_at'] },
        { name: 'audit_logs_actor_created_at_idx', fields: ['actor_user_id', 'created_at'] },
        { name: 'audit_logs_resource_created_at_idx', fields: ['resource_type', 'resource_id', 'created_at'] },
        { name: 'audit_logs_request_id_idx', fields: ['request_id'] },
        { name: 'audit_logs_action_created_at_idx', fields: ['action', 'created_at'] },
        { name: 'audit_logs_domain_created_at_idx', fields: ['domain', 'created_at'] },
        { name: 'audit_logs_created_at_idx', fields: ['created_at'] },
      ],
    },
  );
}
