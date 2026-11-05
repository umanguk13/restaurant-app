import { QueryTypes, Sequelize, Transaction } from 'sequelize';
import { NotificationActor, NotificationListFilters, NotificationPayload, NotificationView } from '../domain/entities';
import { NotificationModel, NotificationRecipientModel } from './models';

interface NotificationRow extends Record<string, unknown> {
  id: string;
  organization_id: string;
  workspace_id: string;
  restaurant_id: string;
  outlet_id: string | null;
  recipient_user_id: string | null;
  type: string;
  category: string;
  severity: string;
  title: string;
  message: string;
  status: 'ACTIVE' | 'REVOKED';
  recipient_status: 'UNREAD' | 'READ' | 'DISMISSED';
  read_at: Date | null;
  dismissed_at: Date | null;
  expires_at: Date | null;
  action_url: string | null;
  metadata: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
}

function toView(row: NotificationRow): NotificationView {
  return {
    id: row.id,
    organizationId: row.organization_id,
    workspaceId: row.workspace_id,
    restaurantId: row.restaurant_id,
    outletId: row.outlet_id,
    recipientUserId: row.recipient_user_id,
    type: row.type as NotificationView['type'],
    category: row.category as NotificationView['category'],
    severity: row.severity as NotificationView['severity'],
    title: row.title,
    message: row.message,
    status: row.status,
    recipientStatus: row.recipient_status,
    readAt: row.read_at,
    dismissedAt: row.dismissed_at,
    expiresAt: row.expires_at,
    actionUrl: row.action_url,
    metadata: row.metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const visibleSelect = `SELECT n.id, n.organization_id, n.workspace_id, n.restaurant_id, n.outlet_id, n.recipient_user_id,
  n.type, n.category, n.severity, n.title, n.message, n.status,
  COALESCE(r.status, 'UNREAD') AS recipient_status, r.read_at, r.dismissed_at,
  n.expires_at, n.action_url, n.metadata, n.created_at, n.updated_at
  FROM notifications n
  LEFT JOIN notification_recipients r ON r.notification_id = n.id AND r.notification_restaurant_id = n.restaurant_id AND r.user_id = :userId`;

function visibilityClause(actor: NotificationActor, visibleOutletIds: string[]): string {
  const outletVisibility = visibleOutletIds.length > 0 ? 'n.outlet_id IN (:visibleOutletIds)' : 'FALSE';
  return `n.organization_id = :organizationId AND n.workspace_id = :workspaceId AND n.restaurant_id = :restaurantId
    AND n.status = 'ACTIVE' AND (n.expires_at IS NULL OR n.expires_at > CURRENT_TIMESTAMP)
    AND (
      n.recipient_user_id = :userId
      OR (n.recipient_user_id IS NULL AND n.targeted = TRUE AND EXISTS (SELECT 1 FROM notification_recipients targeted WHERE targeted.notification_id=n.id AND targeted.notification_restaurant_id=n.restaurant_id AND targeted.user_id=:userId))
      OR (n.recipient_user_id IS NULL AND n.targeted = FALSE AND n.outlet_id IS NULL AND :canReadRestaurant = TRUE)
      OR (n.recipient_user_id IS NULL AND n.targeted = FALSE AND ${outletVisibility})
    )`;
}

function baseReplacements(actor: NotificationActor, visibleOutletIds: string[]) {
  return { organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, userId: actor.authenticatedUserId, visibleOutletIds, canReadRestaurant: actor.canReadRestaurantNotifications === true };
}

function filterClause(filters: NotificationListFilters, replacements: Record<string, unknown>): string {
  const clauses: string[] = [];
  if (filters.status) { clauses.push("COALESCE(r.status, 'UNREAD') = :recipientStatus"); replacements['recipientStatus'] = filters.status; }
  if (filters.unreadOnly) clauses.push("COALESCE(r.status, 'UNREAD') = 'UNREAD'");
  if (filters.severity) { clauses.push('n.severity = :severity'); replacements['severity'] = filters.severity; }
  if (filters.category) { clauses.push('n.category = :category'); replacements['category'] = filters.category; }
  if (filters.type) { clauses.push('n.type = :type'); replacements['type'] = filters.type; }
  if (filters.outletId) { clauses.push('n.outlet_id = :filterOutletId'); replacements['filterOutletId'] = filters.outletId; }
  if (filters.from) { clauses.push('n.created_at >= :fromDate'); replacements['fromDate'] = filters.from; }
  if (filters.to) { clauses.push('n.created_at <= :toDate'); replacements['toDate'] = filters.to; }
  if (filters.status !== 'DISMISSED') clauses.push("COALESCE(r.status, 'UNREAD') <> 'DISMISSED'");
  return clauses.length ? ` AND ${clauses.join(' AND ')}` : '';
}

function mapCreated(model: NotificationModel, status: 'UNREAD' | 'READ' | 'DISMISSED' = 'UNREAD', readAt: Date | null = null, dismissedAt: Date | null = null): NotificationView {
  return {
    id: model.id, organizationId: model.organizationId, workspaceId: model.workspaceId, restaurantId: model.restaurantId,
    outletId: model.outletId, recipientUserId: model.recipientUserId, type: model.type as NotificationView['type'],
    category: model.category as NotificationView['category'], severity: model.severity as NotificationView['severity'],
    title: model.title, message: model.message, status: model.status, recipientStatus: status, readAt, dismissedAt,
    expiresAt: model.expiresAt, actionUrl: model.actionUrl, metadata: model.metadata, createdAt: model.createdAt, updatedAt: model.updatedAt,
  };
}

export class SequelizeNotificationRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async create(actor: NotificationActor, payload: NotificationPayload, transaction: Transaction): Promise<NotificationView> {
    const model = await NotificationModel.create({
      organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId,
      outletId: payload.outletId ?? null, recipientUserId: payload.recipientUserId ?? null,
      targeted: false,
      type: payload.type, category: payload.category, severity: payload.severity, title: payload.title,
      message: payload.message, status: 'ACTIVE', expiresAt: payload.expiresAt ?? null, actionUrl: payload.actionUrl ?? null,
      metadata: payload.metadata ?? null, createdByUserId: actor.authenticatedUserId,
    } as never, { transaction });
    if (payload.recipientUserId) {
      await NotificationRecipientModel.create({ notificationId: model.id, notificationRestaurantId: actor.restaurantId, userId: payload.recipientUserId, status: 'UNREAD', readAt: null, dismissedAt: null } as never, { transaction });
    }
    return mapCreated(model);
  }

  async createForUsers(actor: NotificationActor, payload: NotificationPayload, userIds: string[], transaction: Transaction): Promise<NotificationView> {
    const model = await NotificationModel.create({
      organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId,
      outletId: payload.outletId ?? null, recipientUserId: null,
      targeted: true,
      type: payload.type, category: payload.category, severity: payload.severity, title: payload.title,
      message: payload.message, status: 'ACTIVE', expiresAt: payload.expiresAt ?? null, actionUrl: payload.actionUrl ?? null,
      metadata: payload.metadata ?? null, createdByUserId: actor.authenticatedUserId,
    } as never, { transaction });
    await NotificationRecipientModel.bulkCreate(userIds.map((userId) => ({
      notificationId: model.id,
      notificationRestaurantId: actor.restaurantId,
      userId,
      status: 'UNREAD' as const,
      readAt: null,
      dismissedAt: null,
    })) as never[], { transaction });
    return mapCreated(model);
  }

  async list(actor: NotificationActor, filters: NotificationListFilters, visibleOutletIds: string[]): Promise<{ items: NotificationView[]; total: number }> {
    const replacements: Record<string, unknown> = baseReplacements(actor, visibleOutletIds);
    const filtersSql = filterClause(filters, replacements);
    const visibility = visibilityClause(actor, visibleOutletIds);
    const count = await this.sequelize.query(`SELECT COUNT(*)::int AS total FROM notifications n LEFT JOIN notification_recipients r ON r.notification_id=n.id AND r.notification_restaurant_id=n.restaurant_id AND r.user_id=:userId WHERE ${visibility}${filtersSql}`, { replacements, type: QueryTypes.SELECT }) as Array<{ total: number }>;
    const rows = await this.sequelize.query(`${visibleSelect} WHERE ${visibility}${filtersSql} ORDER BY n.created_at DESC, n.id DESC LIMIT :limit OFFSET :offset`, { replacements: { ...replacements, limit: filters.pageSize, offset: (filters.page - 1) * filters.pageSize }, type: QueryTypes.SELECT }) as NotificationRow[];
    return { items: rows.map(toView), total: Number(count[0]?.total ?? 0) };
  }

  async get(actor: NotificationActor, id: string, visibleOutletIds: string[]): Promise<NotificationView | null> {
    const rows = await this.sequelize.query(`${visibleSelect} WHERE n.id=:id AND ${visibilityClause(actor, visibleOutletIds)} LIMIT 1`, { replacements: { ...baseReplacements(actor, visibleOutletIds), id }, type: QueryTypes.SELECT }) as NotificationRow[];
    return rows[0] ? toView(rows[0]) : null;
  }

  async createRecipientState(notification: NotificationModel, userId: string, transaction: Transaction): Promise<NotificationRecipientModel> {
    const [state] = await NotificationRecipientModel.findOrCreate({
      where: { notificationId: notification.id, userId },
      defaults: { notificationId: notification.id, notificationRestaurantId: notification.restaurantId, userId, status: 'UNREAD', readAt: null, dismissedAt: null } as never,
      transaction,
    });
    return state;
  }

  async updateRecipientState(notification: NotificationModel, userId: string, status: 'READ' | 'DISMISSED', transaction: Transaction): Promise<NotificationRecipientModel> {
    const recipient = await this.createRecipientState(notification, userId, transaction);
    const now = new Date();
    if (status === 'READ') await recipient.update({ status, readAt: recipient.readAt ?? now, updatedAt: now }, { transaction });
    else await recipient.update({ status, dismissedAt: recipient.dismissedAt ?? now, updatedAt: now }, { transaction });
    return recipient;
  }

  async getBaseById(id: string, transaction?: Transaction): Promise<NotificationModel | null> {
    return NotificationModel.findByPk(id, { transaction });
  }

  async markAllRead(actor: NotificationActor, outletId: string | null, visibleOutletIds: string[], transaction: Transaction): Promise<number> {
    const replacements: Record<string, unknown> = baseReplacements(actor, visibleOutletIds);
    const visibility = visibilityClause(actor, visibleOutletIds);
    const outletClause = outletId ? ' AND n.outlet_id = :readAllOutletId' : '';
    if (outletId) replacements['readAllOutletId'] = outletId;
    const rows = await this.sequelize.query(`INSERT INTO notification_recipients (id, notification_id, notification_restaurant_id, user_id, status, read_at, dismissed_at, created_at, updated_at)
      SELECT gen_random_uuid(), n.id, n.restaurant_id, :userId, 'READ', CURRENT_TIMESTAMP, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      FROM notifications n LEFT JOIN notification_recipients current_state ON current_state.notification_id=n.id AND current_state.notification_restaurant_id=n.restaurant_id AND current_state.user_id=:userId
      WHERE ${visibility}${outletClause} AND COALESCE(current_state.status, 'UNREAD')='UNREAD'
      ON CONFLICT (notification_id, user_id) DO UPDATE SET status='READ', read_at=COALESCE(notification_recipients.read_at, CURRENT_TIMESTAMP), updated_at=CURRENT_TIMESTAMP
      WHERE notification_recipients.status='UNREAD' RETURNING id`, { replacements, transaction, type: QueryTypes.SELECT }) as Array<{ id: string }>;
    return rows.length;
  }

  async unreadCount(actor: NotificationActor, visibleOutletIds: string[], outletId?: string | null): Promise<{ total: number; critical: number; warning: number; info: number }> {
    if (outletId && !visibleOutletIds.includes(outletId)) return { total: 0, critical: 0, warning: 0, info: 0 };
    const replacements: Record<string, unknown> = baseReplacements(actor, visibleOutletIds);
    const outletClause = outletId ? ' AND n.outlet_id = :outletId' : '';
    if (outletId) replacements['outletId'] = outletId;
    const rows = await this.sequelize.query(`SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE n.severity='CRITICAL')::int AS critical,
      COUNT(*) FILTER (WHERE n.severity='WARNING')::int AS warning,
      COUNT(*) FILTER (WHERE n.severity='INFO')::int AS info
      FROM notifications n LEFT JOIN notification_recipients r ON r.notification_id=n.id AND r.notification_restaurant_id=n.restaurant_id AND r.user_id=:userId
      WHERE ${visibilityClause(actor, visibleOutletIds)} AND COALESCE(r.status,'UNREAD')='UNREAD'${outletClause}`, { replacements, type: QueryTypes.SELECT }) as Array<{ total: number; critical: number; warning: number; info: number }>;
    return { total: Number(rows[0]?.total ?? 0), critical: Number(rows[0]?.critical ?? 0), warning: Number(rows[0]?.warning ?? 0), info: Number(rows[0]?.info ?? 0) };
  }
}
