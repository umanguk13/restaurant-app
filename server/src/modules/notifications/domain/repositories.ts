import { Transaction } from 'sequelize';
import { NotificationActor, NotificationListFilters, NotificationPayload, NotificationView } from './entities';

export interface NotificationRepository {
  create(actor: NotificationActor, payload: NotificationPayload, transaction: Transaction): Promise<NotificationView>;
  createMany(actor: NotificationActor, payload: NotificationPayload, userIds: string[], transaction: Transaction): Promise<NotificationView[]>;
  list(actor: NotificationActor, filters: NotificationListFilters, visibleOutletIds: string[]): Promise<{ items: NotificationView[]; total: number }>;
  get(actor: NotificationActor, id: string, visibleOutletIds: string[]): Promise<NotificationView | null>;
}
