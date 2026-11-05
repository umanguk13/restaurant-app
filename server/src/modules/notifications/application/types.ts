import { NotificationActor, NotificationPayload, NotificationView } from '../domain/entities';

export interface CreateNotificationInput extends NotificationPayload { idempotencyKey: string; }
export interface CreateNotificationForUsersInput extends Omit<NotificationPayload, 'recipientUserId'> { userIds: string[]; idempotencyKey: string; }
export interface NotificationDependencies {
  sequelize: import('sequelize').Sequelize;
  audit: import('../../audit/application/audit-service').AuditService;
}
export interface NotificationUseCases {
  createNotification(actor: NotificationActor, input: CreateNotificationInput): Promise<NotificationView>;
  createNotificationForUsers(actor: NotificationActor, input: CreateNotificationForUsersInput): Promise<NotificationView[]>;
  listNotifications(actor: NotificationActor, filters: import('../domain/entities').NotificationListFilters, visibleOutletIds: string[]): Promise<{ data: NotificationView[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>;
  getNotification(actor: NotificationActor, id: string, visibleOutletIds: string[]): Promise<NotificationView>;
  markRead(actor: NotificationActor, id: string, visibleOutletIds: string[]): Promise<NotificationView>;
  dismiss(actor: NotificationActor, id: string, visibleOutletIds: string[]): Promise<NotificationView>;
  markAllRead(actor: NotificationActor, outletId?: string | null, visibleOutletIds?: string[]): Promise<{ updatedCount: number }>;
  unreadCount(actor: NotificationActor, visibleOutletIds: string[], outletId?: string | null): Promise<{ total: number; critical: number; warning: number; info: number }>;
}
