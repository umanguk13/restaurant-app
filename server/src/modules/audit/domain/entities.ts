import { OwnershipScope } from '../../access/domain/entities';

export type UUID = string;

export const AUDIT_DOMAINS = [
  'AUTH',
  'ACCESS',
  'TENANCY',
  'AUTHORIZATION',
  'SYSTEM',
  'MENU',
  'ORDER',
  'KITCHEN',
  'INVENTORY',
  'PROCUREMENT',
  'PAYMENT',
  'REFUND',
  'CUSTOMER',
  'REPORT',
  'NOTIFICATION',
  'WORKFORCE',
  'ONLINE_ORDERING',
  'SETTINGS',
  'FEEDBACK',
] as const;

export const AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'READ',
  'LOGIN',
  'LOGOUT',
  'LOGIN_FAILED',
  'PASSWORD_CHANGED',
  'TOKEN_REFRESHED',
  'ROLE_ASSIGNED',
  'ROLE_REMOVED',
  'PERMISSION_GRANTED',
  'PERMISSION_REVOKED',
  'AUTHORIZATION_DENIED',
  'EXPORT',
  'IMPORT',
  'CONFIG_CHANGED',
  'ORDER_CREATED',
  'ORDER_UPDATED',
  'ORDER_PLACED',
  'ORDER_CONFIRMED',
  'ORDER_CANCELLED',
  'ORDER_STATUS_CHANGED',
  'ORDER_VOIDED',
  'ORDER_DISCOUNT_CHANGED',
  'ORDER_ITEM_CHANGED',
  'KITCHEN_CREATED',
  'KITCHEN_UPDATED',
  'KITCHEN_STATION_CREATED',
  'KITCHEN_STATION_UPDATED',
  'KOT_CREATED',
  'KOT_UPDATED',
  'KOT_QUEUED',
  'KOT_STARTED',
  'KOT_READY',
  'KOT_COMPLETED',
  'KOT_CANCELLED',
  'KOT_STATUS_CHANGED',
  'KOT_REPRINTED',
  'KOT_VOIDED',
  'KOT_ITEM_STATUS_CHANGED',
  'INVENTORY_CATEGORY_CREATED',
  'INVENTORY_CATEGORY_UPDATED',
  'INVENTORY_UNIT_CREATED',
  'INVENTORY_UNIT_UPDATED',
  'INVENTORY_ITEM_CREATED',
  'INVENTORY_ITEM_UPDATED',
  'REORDER_CONFIG_CREATED',
  'REORDER_CONFIG_UPDATED',
  'RECIPE_CREATED',
  'RECIPE_UPDATED',
  'RECIPE_ACTIVATED',
  'RECIPE_ARCHIVED',
  'STOCK_OPENING_CREATED',
  'STOCK_ADJUSTED',
  'STOCK_TRANSFERRED',
  'STOCK_RESERVED',
  'STOCK_RELEASED',
  'STOCK_CONSUMED',
  'STOCK_CONSUMED_FOR_ORDER',
  'INVENTORY_SALE_CONSUMPTION_REVERSED',
  'SUPPLIER_CREATED',
  'SUPPLIER_UPDATED',
  'PURCHASE_ORDER_CREATED',
  'PURCHASE_ORDER_UPDATED',
  'PURCHASE_ORDER_SUBMITTED',
  'PURCHASE_ORDER_APPROVED',
  'PURCHASE_ORDER_REJECTED',
  'PURCHASE_ORDER_CANCELLED',
  'GOODS_RECEIPT_CREATED',
  'GOODS_RECEIPT_POSTED',
  'GOODS_RECEIPT_CANCELLED',
  'PAYMENT_CREATED',
  'PAYMENT_UPDATED',
  'PAYMENT_AUTHORIZED',
  'PAYMENT_CAPTURED',
  'PAYMENT_FAILED',
  'PAYMENT_CANCELLED',
  'REFUND_CREATED',
  'REFUND_PROCESSED',
  'REFUND_CANCELLED',
  'WORKFORCE_PERFORMANCE_PERIOD_CREATED',
  'WORKFORCE_PERFORMANCE_PERIOD_ACTIVATED',
  'WORKFORCE_PERFORMANCE_PERIOD_CLOSED',
  'WORKFORCE_PERFORMANCE_TARGET_CREATED',
  'WORKFORCE_PERFORMANCE_CALCULATED',
  'WORKFORCE_PERFORMANCE_RECALCULATED',
  'WORKFORCE_PERFORMANCE_EXPORTED',
] as const;

export const AUDIT_STATUSES = ['SUCCESS', 'FAILURE', 'DENIED'] as const;
export const AUDIT_ACTOR_TYPES = ['USER', 'SYSTEM', 'ANONYMOUS'] as const;

export type AuditDomain = (typeof AUDIT_DOMAINS)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type AuditStatus = (typeof AUDIT_STATUSES)[number];
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

export interface BaseAuditEntity {
  id: UUID;
  createdAt: Date;
}

export interface AuditLog extends BaseAuditEntity {
  organizationId: UUID;
  scope?: OwnershipScope;
  workspaceId?: UUID | null;
  restaurantId?: UUID | null;
  outletId?: UUID | null;
  actorType: AuditActorType;
  actorUserId?: UUID | null;
  sessionId?: UUID | null;
  requestId?: string | null;
  action: AuditAction;
  domain: AuditDomain;
  resourceType?: string | null;
  resourceId?: UUID | null;
  scopeType: OwnershipScope;
  scopeId: UUID;
  status: AuditStatus;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

export interface AuditLogListQuery {
  page?: number;
  pageSize?: number;
  sortBy?: 'createdAt';
  sortOrder?: 'asc' | 'desc';
  organizationId?: UUID;
  workspaceId?: UUID;
  restaurantId?: UUID;
  outletId?: UUID;
  actorUserId?: UUID;
  domain?: AuditDomain | string;
  action?: AuditAction | string;
  status?: AuditStatus | string;
  resourceType?: string;
  resourceId?: UUID;
  requestId?: string;
  fromDate?: string;
  toDate?: string;
}

export interface PagedResult<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
