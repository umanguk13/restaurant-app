import { createHash } from 'crypto';
import { UniqueConstraintError } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { UserModel, UserRoleAssignmentModel } from '../../access/infrastructure/models';
import { OutletModel, RestaurantModel, WorkspaceModel } from '../../tenancy/infrastructure/models';
import { AuditService } from '../../audit/application/audit-service';
import { NotificationActor, NotificationListFilters, NotificationPayload, NotificationView } from '../domain/entities';
import { defaultSeverity, notificationCategories } from '../domain/catalog';
import { sanitizeNotificationMetadata } from '../domain/sanitization';
import { transitionRecipientStatus } from '../domain/lifecycle';
import { NotificationIdempotencyModel, NotificationModel, NotificationRecipientModel } from '../infrastructure/models';
import { SequelizeNotificationRepository } from '../infrastructure/repositories';
import { CreateNotificationForUsersInput, CreateNotificationInput, NotificationDependencies, NotificationUseCases } from './types';

function conflict(message: string): never { throw new AppError('RESOURCE_CONFLICT', message, 409); }
function notFound(): never { throw new AppError('NOT_FOUND', 'Notification not found.', 404); }
function forceCreationFailure(): void {
  if (process.env.NODE_ENV === 'test' && process.env.NOTIFICATIONS_RUNTIME === '1' && process.env.NOTIFICATIONS_FORCE_CREATE_FAILURE === '1') {
    throw new AppError('DATABASE_ERROR', 'Forced notification creation failure.', 503);
  }
}
function safeActionUrl(actionUrl?: string | null): string | null {
  if (!actionUrl) return null;
  if (!actionUrl.startsWith('/') || actionUrl.startsWith('//') || actionUrl.includes('\\') || /[\r\n\s]/.test(actionUrl)) {
    throw new AppError('VALIDATION_ERROR', 'actionUrl must be an application-relative path.', 400);
  }
  return actionUrl;
}
function normalizePayload(input: NotificationPayload): NotificationPayload {
  const expectedCategory = notificationCategories[input.type];
  if (!expectedCategory) throw new AppError('VALIDATION_ERROR', 'Notification type is not supported.', 400);
  if (input.category !== expectedCategory) throw new AppError('VALIDATION_ERROR', 'Notification category does not match its type.', 400, { category: ['Category/type mismatch'] });
  const title = input.title.trim();
  const message = input.message.trim();
  if (!title || !message) throw new AppError('VALIDATION_ERROR', 'Notification title and message are required.', 400);
  return {
    ...input,
    title,
    message,
    outletId: input.outletId ?? null,
    recipientUserId: input.recipientUserId ?? null,
    severity: input.severity ?? defaultSeverity[input.type],
    expiresAt: input.expiresAt ?? null,
    actionUrl: safeActionUrl(input.actionUrl),
    metadata: sanitizeNotificationMetadata(input.metadata),
  };
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((result, key) => {
      result[key] = canonical((value as Record<string, unknown>)[key]);
      return result;
    }, {});
  }
  return value;
}
function requestHash(value: unknown): string { return createHash('sha256').update(JSON.stringify(canonical(value)), 'utf8').digest('hex'); }
function requireIdempotencyKey(key: string): string {
  const normalized = key.trim();
  if (!normalized || normalized.length > 120) throw new AppError('VALIDATION_ERROR', 'A valid Idempotency-Key header is required.', 400);
  return normalized;
}

export function createNotificationUseCases(dependencies: NotificationDependencies): NotificationUseCases {
  const repository = new SequelizeNotificationRepository(dependencies.sequelize);

  async function validateTenant(actor: NotificationActor, outletId?: string | null): Promise<void> {
    const workspace = await WorkspaceModel.findOne({ where: { id: actor.workspaceId, organizationId: actor.organizationId } });
    const restaurant = await RestaurantModel.findOne({ where: { id: actor.restaurantId, workspaceId: actor.workspaceId } });
    if (!workspace || !restaurant) throw new AppError('INVALID_AUTHORIZATION_SCOPE', 'Authenticated restaurant scope is invalid.', 403);
    if (outletId) {
      const outlet = await OutletModel.findOne({ where: { id: outletId, restaurantId: actor.restaurantId, status: 'ACTIVE' } });
      if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found.', 404);
    }
  }

  async function validateRecipients(actor: NotificationActor, userIds: string[], outletId?: string | null): Promise<void> {
    const users = await UserModel.findAll({ where: { id: userIds, organizationId: actor.organizationId, status: 'ACTIVE' } });
    if (users.length !== new Set(userIds).size) throw new AppError('VALIDATION_ERROR', 'Every recipient must be an active user in the authenticated organization.', 400);
    const assignments = await UserRoleAssignmentModel.findAll({ where: { userId: userIds }, attributes: ['userId', 'scopeType', 'scopeId'] });
    const restaurantOutlets = outletId ? [] : await OutletModel.findAll({ where: { restaurantId: actor.restaurantId }, attributes: ['id'] });
    const validOutletIds = new Set(restaurantOutlets.map((outlet) => outlet.id));
    for (const userId of userIds) {
      const memberships = assignments.filter((assignment) => assignment.userId === userId);
      const member = memberships.some((assignment) => {
        if (assignment.scopeType === 'ORGANIZATION') return assignment.scopeId === actor.organizationId;
        if (assignment.scopeType === 'WORKSPACE') return assignment.scopeId === actor.workspaceId;
        if (assignment.scopeType === 'RESTAURANT') return assignment.scopeId === actor.restaurantId;
        return outletId ? assignment.scopeId === outletId : validOutletIds.has(assignment.scopeId);
      });
      if (!member) throw new AppError('VALIDATION_ERROR', 'Every recipient must be assigned within the authenticated restaurant and outlet scope.', 400);
    }
  }

  async function createWithIdempotency(actor: NotificationActor, keyValue: string, inputHash: string, create: (transaction: import('sequelize').Transaction) => Promise<NotificationView[]>): Promise<NotificationView[]> {
    const idempotencyKey = requireIdempotencyKey(keyValue);
    const lookup = { restaurantId: actor.restaurantId, idempotencyKey };
    const replay = async (): Promise<NotificationView[] | null> => {
      const existing = await NotificationIdempotencyModel.findOne({ where: lookup });
      if (!existing) return null;
      if (existing.actorUserId !== actor.authenticatedUserId || existing.payloadHash !== inputHash) conflict('Idempotency-Key was already used for another notification payload.');
      const notifications = await NotificationModel.findAll({ where: { id: existing.notificationIds, restaurantId: actor.restaurantId }, order: [['createdAt', 'DESC'], ['id', 'DESC']] });
      return notifications.map((notification) => ({
        id: notification.id, organizationId: notification.organizationId, workspaceId: notification.workspaceId, restaurantId: notification.restaurantId,
        outletId: notification.outletId, recipientUserId: notification.recipientUserId, type: notification.type as NotificationView['type'],
        category: notification.category as NotificationView['category'], severity: notification.severity as NotificationView['severity'], title: notification.title,
        message: notification.message, status: notification.status, recipientStatus: 'UNREAD', readAt: null, dismissedAt: null,
        expiresAt: notification.expiresAt, actionUrl: notification.actionUrl, metadata: notification.metadata, createdAt: notification.createdAt, updatedAt: notification.updatedAt,
      }));
    };
    try {
      return await dependencies.sequelize.transaction(async (transaction) => {
        const existing = await NotificationIdempotencyModel.findOne({ where: lookup, transaction, lock: transaction.LOCK.UPDATE });
        if (existing) {
          if (existing.actorUserId !== actor.authenticatedUserId || existing.payloadHash !== inputHash) conflict('Idempotency-Key was already used for another notification payload.');
          const notifications = await NotificationModel.findAll({ where: { id: existing.notificationIds, restaurantId: actor.restaurantId }, transaction, order: [['createdAt', 'DESC'], ['id', 'DESC']] });
          return notifications.map((notification) => ({
            id: notification.id, organizationId: notification.organizationId, workspaceId: notification.workspaceId, restaurantId: notification.restaurantId,
            outletId: notification.outletId, recipientUserId: notification.recipientUserId, type: notification.type as NotificationView['type'],
            category: notification.category as NotificationView['category'], severity: notification.severity as NotificationView['severity'], title: notification.title,
            message: notification.message, status: notification.status, recipientStatus: 'UNREAD', readAt: null, dismissedAt: null,
            expiresAt: notification.expiresAt, actionUrl: notification.actionUrl, metadata: notification.metadata, createdAt: notification.createdAt, updatedAt: notification.updatedAt,
          }));
        }
        const record = await NotificationIdempotencyModel.create({ organizationId: actor.organizationId, restaurantId: actor.restaurantId, actorUserId: actor.authenticatedUserId, idempotencyKey, payloadHash: inputHash, notificationIds: [] } as never, { transaction });
        const created = await create(transaction);
        await record.update({ notificationIds: created.map((notification) => notification.id) }, { transaction });
        return created;
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        const existing = await replay();
        if (existing) return existing;
      }
      throw error;
    }
  }

  async function recordAudit(actor: NotificationActor, action: 'CREATE' | 'UPDATE' | 'DELETE', resourceType: string, resourceId: string, metadata: Record<string, unknown>, transaction: import('sequelize').Transaction, outletId: string | null): Promise<void> {
    await dependencies.audit.record({
      organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, outletId,
      actorType: 'USER', actorUserId: actor.authenticatedUserId, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null,
      action, domain: 'NOTIFICATION' as never, resourceType, resourceId, scopeType: outletId ? 'OUTLET' : 'RESTAURANT',
      scopeId: outletId ?? actor.restaurantId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null,
      metadata,
    }, { transaction });
  }

  function auditSafeNotification(notification: NotificationView): Record<string, unknown> {
    return { notificationId: notification.id, type: notification.type, category: notification.category, severity: notification.severity, recipientUserId: notification.recipientUserId };
  }

  async function createNotification(actor: NotificationActor, input: CreateNotificationInput): Promise<NotificationView> {
    const payload = normalizePayload(input);
    await validateTenant(actor, payload.outletId);
    if (payload.recipientUserId) await validateRecipients(actor, [payload.recipientUserId], payload.outletId);
    const inputHash = requestHash({ actorUserId: actor.authenticatedUserId, payload });
    const created = await createWithIdempotency(actor, input.idempotencyKey, inputHash, async (transaction) => {
      const notification = await repository.create(actor, payload, transaction);
      forceCreationFailure();
      await recordAudit(actor, 'CREATE', 'NOTIFICATION', notification.id, auditSafeNotification(notification), transaction, payload.outletId ?? null);
      return [notification];
    });
    return created[0];
  }

  async function createNotificationForUsers(actor: NotificationActor, input: CreateNotificationForUsersInput): Promise<NotificationView[]> {
    const { userIds: requestedUserIds, idempotencyKey, ...notificationInput } = input;
    const payload = normalizePayload({ ...notificationInput, recipientUserId: null });
    const userIds = [...new Set(requestedUserIds)].sort();
    if (userIds.length === 0) throw new AppError('VALIDATION_ERROR', 'At least one recipient is required.', 400);
    await validateTenant(actor, payload.outletId);
    await validateRecipients(actor, userIds, payload.outletId);
    const inputHash = requestHash({ actorUserId: actor.authenticatedUserId, payload, userIds });
    return createWithIdempotency(actor, idempotencyKey, inputHash, async (transaction) => {
      const created = await repository.createForUsers(actor, payload, userIds, transaction);
      forceCreationFailure();
      await recordAudit(actor, 'CREATE', 'NOTIFICATION_BULK', created.id, { type: payload.type, category: payload.category, severity: payload.severity, recipientCount: userIds.length, notificationIds: [created.id] }, transaction, payload.outletId ?? null);
      return [created];
    });
  }

  async function listNotifications(actor: NotificationActor, filters: NotificationListFilters, visibleOutletIds: string[]) {
    if (filters.from && filters.to && filters.from > filters.to) throw new AppError('VALIDATION_ERROR', 'from cannot be after to.', 400);
    if (filters.outletId && !visibleOutletIds.includes(filters.outletId)) throw new AppError('NOT_FOUND', 'Notification not found.', 404);
    const result = await repository.list(actor, filters, visibleOutletIds);
    return { data: result.items, pagination: { page: filters.page, pageSize: filters.pageSize, total: result.total, totalPages: Math.ceil(result.total / filters.pageSize) } };
  }

  async function getNotification(actor: NotificationActor, id: string, visibleOutletIds: string[]): Promise<NotificationView> {
    const notification = await repository.get(actor, id, visibleOutletIds);
    if (!notification) notFound();
    return notification;
  }

  async function changeRecipientState(actor: NotificationActor, id: string, next: 'READ' | 'DISMISSED', visibleOutletIds: string[]): Promise<NotificationView> {
    const notification = await getNotification(actor, id, visibleOutletIds);
    const nextStatus = transitionRecipientStatus(notification.recipientStatus, next);
    if (nextStatus === notification.recipientStatus) return notification;
    await dependencies.sequelize.transaction(async (transaction) => {
      const base = await repository.getBaseById(notification.id, transaction);
      if (!base || base.restaurantId !== actor.restaurantId || base.organizationId !== actor.organizationId) notFound();
      const state = await repository.createRecipientState(base, actor.authenticatedUserId, transaction);
      if (state.status === 'DISMISSED' && next === 'READ') transitionRecipientStatus('DISMISSED', 'READ');
      if (state.status !== nextStatus) {
        const now = new Date();
        await state.update(nextStatus === 'READ' ? { status: 'READ', readAt: state.readAt ?? now, updatedAt: now } : { status: 'DISMISSED', dismissedAt: state.dismissedAt ?? now, updatedAt: now }, { transaction });
        await recordAudit(actor, next === 'READ' ? 'UPDATE' : 'DELETE', next === 'READ' ? 'NOTIFICATION_READ' : 'NOTIFICATION_DISMISSED', notification.id, { notificationId: notification.id, status: nextStatus }, transaction, notification.outletId);
      }
    });
    return (await repository.get(actor, id, visibleOutletIds)) ?? notFound();
  }

  async function markAllRead(actor: NotificationActor, outletId?: string | null, visibleOutletIds: string[] = []) {
    if (outletId && !visibleOutletIds.includes(outletId)) throw new AppError('NOT_FOUND', 'Outlet not found.', 404);
    return dependencies.sequelize.transaction(async (transaction) => {
      const updatedCount = await repository.markAllRead(actor, outletId ?? null, visibleOutletIds, transaction);
      if (updatedCount > 0) await recordAudit(actor, 'UPDATE', 'NOTIFICATION_READ_ALL', actor.restaurantId, { updatedCount, outletId: outletId ?? null }, transaction, outletId ?? null);
      return { updatedCount };
    });
  }

  return {
    createNotification,
    createNotificationForUsers,
    listNotifications,
    getNotification,
    markRead: (actor, id, visibleOutletIds) => changeRecipientState(actor, id, 'READ', visibleOutletIds),
    dismiss: (actor, id, visibleOutletIds) => changeRecipientState(actor, id, 'DISMISSED', visibleOutletIds),
    markAllRead,
    unreadCount: (actor, visibleOutletIds, outletId) => {
      if (outletId && !visibleOutletIds.includes(outletId)) notFound();
      return repository.unreadCount(actor, visibleOutletIds, outletId);
    },
  };
}
