export type NotificationType =
  | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'ORDER_DELAYED' | 'ORDER_CANCELLED' | 'KOT_DELAYED'
  | 'PAYMENT_FAILED' | 'PAYMENT_REFUND' | 'PURCHASE_ORDER_PENDING' | 'PURCHASE_ORDER_APPROVED'
  | 'PURCHASE_ORDER_REJECTED' | 'GOODS_RECEIPT_POSTED' | 'CUSTOMER_FEEDBACK' | 'LOYALTY_EVENT'
  | 'SYSTEM_ALERT' | 'SECURITY_ALERT';
export type NotificationCategory = 'ORDER' | 'KITCHEN' | 'INVENTORY' | 'PROCUREMENT' | 'PAYMENT' | 'CUSTOMER' | 'LOYALTY' | 'SYSTEM' | 'SECURITY';
export type NotificationSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
export type NotificationStatus = 'ACTIVE' | 'REVOKED';
export type NotificationRecipientStatus = 'UNREAD' | 'READ' | 'DISMISSED';

export interface NotificationActor {
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  authenticatedUserId: string;
  canReadRestaurantNotifications?: boolean;
  sessionId?: string | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface NotificationPayload {
  outletId?: string | null;
  recipientUserId?: string | null;
  type: NotificationType;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  expiresAt?: Date | null;
  actionUrl?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface NotificationListFilters {
  page: number;
  pageSize: number;
  status?: NotificationRecipientStatus;
  severity?: NotificationSeverity;
  category?: NotificationCategory;
  type?: NotificationType;
  unreadOnly?: boolean;
  outletId?: string;
  from?: Date;
  to?: Date;
}

export interface NotificationView {
  id: string;
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId: string | null;
  recipientUserId: string | null;
  type: NotificationType;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  status: NotificationStatus;
  recipientStatus: NotificationRecipientStatus;
  readAt: Date | null;
  dismissedAt: Date | null;
  expiresAt: Date | null;
  actionUrl: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}
