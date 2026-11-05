export type UUID = string;

export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'PICKUP' | 'ONLINE' | 'QR_ORDER';
export type OrderSource = 'POS' | 'ONLINE' | 'QR' | 'API' | 'IMPORT' | 'ADMIN';
export type OrderStatus = 'DRAFT' | 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
export type OrderDiscountType = 'PERCENTAGE' | 'FIXED';
export type OrderPaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'ONLINE' | 'GIFT_CARD' | 'WALLET' | 'OTHER';
export type OrderPaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';

export interface PagedResult<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface BaseOrderEntity {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderItemModifier extends BaseOrderEntity {
  orderItemId: UUID;
  modifierId: UUID | null;
  name: string;
  priceAdjustment: string;
  quantity: number;
  totalAdjustment: string;
}

export interface OrderItem extends BaseOrderEntity {
  orderId: UUID;
  menuItemId: UUID | null;
  variantId?: UUID | null;
  variantName?: string | null;
  variantSku?: string | null;
  sku: string;
  name: string;
  description?: string | null;
  quantity: number;
  unitPrice: string;
  lineSubtotal: string;
  discountAmount: string;
  taxAmount: string;
  lineTotal: string;
  notes?: string | null;
  displayOrder: number;
  modifiers?: OrderItemModifier[];
}

export interface OrderDiscount extends BaseOrderEntity {
  orderId: UUID;
  name: string;
  code?: string | null;
  type: OrderDiscountType;
  value: string;
  amount: string;
  reason?: string | null;
}

export interface OrderTax extends BaseOrderEntity {
  orderId: UUID;
  taxCategoryId?: UUID | null;
  name: string;
  rate: string;
  taxableAmount: string;
  amount: string;
}

export interface OrderPayment extends BaseOrderEntity {
  orderId: UUID;
  paymentMethod: OrderPaymentMethod;
  amount: string;
  status: OrderPaymentStatus;
  reference?: string | null;
  paidAt?: Date | null;
}

export interface OrderStatusHistory extends BaseOrderEntity {
  orderId: UUID;
  fromStatus?: OrderStatus | null;
  toStatus: OrderStatus;
  changedBy?: UUID | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface Order extends BaseOrderEntity {
  organizationId: UUID;
  workspaceId: UUID;
  restaurantId: UUID;
  outletId?: UUID | null;
  orderNumber: string;
  orderType: OrderType;
  status: OrderStatus;
  customerId?: UUID | null;
  tableId?: UUID | null;
  orderingSessionId?: UUID | null;
  source: OrderSource;
  currency: string;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  serviceChargeTotal: string;
  roundingAdjustment: string;
  grandTotal: string;
  notes?: string | null;
  placedAt?: Date | null;
  confirmedAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;
  cancelReason?: string | null;
  voidedAt?: Date | null;
  voidReason?: string | null;
  createdBy: UUID;
  updatedBy: UUID;
  operatorStaffId?: UUID | null;
  items?: OrderItem[];
  discounts?: OrderDiscount[];
  taxes?: OrderTax[];
  payments?: OrderPayment[];
  statusHistory?: OrderStatusHistory[];
}

export interface OrderItemModifierInput {
  modifierId: UUID;
  quantity?: number;
}

export interface OrderItemInput {
  menuItemId: UUID;
  variantId?: UUID | null;
  variantName?: string | null;
  variantSku?: string | null;
  quantity: number;
  notes?: string | null;
  displayOrder?: number;
  modifiers?: OrderItemModifierInput[];
}

export interface OrderDiscountInput {
  name: string;
  code?: string | null;
  type: OrderDiscountType;
  value: string;
  reason?: string | null;
}

export interface OrderPaymentInput {
  paymentMethod: OrderPaymentMethod;
  amount: string;
  status?: OrderPaymentStatus;
  reference?: string | null;
  paidAt?: Date | null;
}

export interface CreateOrderInput {
  organizationId: UUID;
  workspaceId: UUID;
  restaurantId: UUID;
  outletId?: UUID | null;
  orderType: OrderType;
  source: OrderSource;
  currency?: string;
  customerId?: UUID | null;
  tableId?: UUID | null;
  orderingSessionId?: UUID | null;
  operatorStaffId?: UUID | null;
  notes?: string | null;
  items: OrderItemInput[];
  discounts?: OrderDiscountInput[];
  payments?: OrderPaymentInput[];
  idempotencyKey?: string | null;
}

export interface UpdateOrderInput {
  orderType?: OrderType;
  source?: OrderSource;
  currency?: string;
  customerId?: UUID | null;
  tableId?: UUID | null;
  orderingSessionId?: UUID | null;
  notes?: string | null;
  items?: OrderItemInput[];
  discounts?: OrderDiscountInput[];
  payments?: OrderPaymentInput[];
}

export interface ListOrdersQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  restaurantId?: UUID;
  outletId?: UUID;
  status?: OrderStatus | string;
  orderType?: OrderType | string;
  source?: OrderSource | string;
  customerId?: UUID;
  fromDate?: string;
  toDate?: string;
  orderNumber?: string;
  search?: string;
}

export interface TransitionOrderStatusInput {
  orderId: UUID;
  toStatus: OrderStatus;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface RequestActorContext {
  organizationId?: UUID | null;
  workspaceId?: UUID | null;
  restaurantId?: UUID | null;
  outletId?: UUID | null;
  authenticatedUserId?: UUID | null;
  systemActor?: {
    type: 'AGGREGATOR';
    integrationId: UUID;
    provider: 'ZOMATO' | 'SWIGGY';
    externalEventId: string;
  } | null;
  sessionId?: UUID | null;
  requestId?: string | null;
  correlationId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}
