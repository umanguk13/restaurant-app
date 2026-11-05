import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce, throwError } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';

export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'PICKUP' | 'ONLINE' | 'QR_ORDER';
export type OrderStatus = 'DRAFT' | 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
export type OrderSource = 'POS' | 'ONLINE' | 'QR' | 'API' | 'IMPORT' | 'ADMIN';

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string | null;
  variantId?: string | null;
  variantName?: string | null;
  variantSku?: string | null;
  sku: string;
  name: string;
  description: string | null;
  quantity: number;
  unitPrice: string;
  lineSubtotal: string;
  discountAmount: string;
  taxAmount: string;
  lineTotal: string;
  notes: string | null;
  displayOrder: number;
  modifiers?: Array<{ modifierId: string | null; quantity: number }>;
}

export interface OrderStatusHistory {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'CAPTURED' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'FAILED' | 'CANCELLED';
export type RefundStatus = 'PENDING' | 'PROCESSED' | 'FAILED' | 'CANCELLED';

export interface OrderFinancialDisposition {
  mode: 'NOT_APPLICABLE' | 'MANUAL';
  payments: Array<{
    id: string;
    paymentNumber: string;
    status: PaymentStatus;
    paymentMethod: 'CASH' | 'CARD' | 'UPI' | 'WALLET' | 'BANK_TRANSFER' | 'OTHER';
    currency: string;
    totalAmount: string;
    refundableAmount: string;
    pendingRefundAmount: string;
    processedRefundAmount: string;
    reference?: string | null;
    refunds: Array<{
      id: string;
      refundNumber: string;
      status: RefundStatus;
      amount: string;
      reason: string;
      reference?: string | null;
      processedAt?: string | null;
      createdAt: string;
    }>;
  }>;
  totals: {
    capturedAmount: string;
    pendingRefundAmount: string;
    processedRefundAmount: string;
    refundableAmount: string;
  };
}

export interface Order {
  id: string;
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId: string | null;
  orderNumber: string;
  orderType: OrderType;
  status: string;
  customerId: string | null;
  tableId: string | null;
  source: OrderSource;
  currency: string;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  serviceChargeTotal: string;
  roundingAdjustment: string;
  grandTotal: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  placedAt: string | null;
  confirmedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason?: string | null;
  voidedAt?: string | null;
  voidReason?: string | null;
  statusHistory?: OrderStatusHistory[];
  items?: OrderItem[];
  financialDisposition?: OrderFinancialDisposition;
}

export interface PosMenuItem {
  id: string;
  categoryId: string;
  name: string;
  sku: string;
  description: string | null;
  itemType: string;
  isVegetarian: boolean;
  isAvailable: boolean;
  status: string;
}

export interface PosMenuItemVariant {
  id: string;
  menuItemId: string;
  name: string;
  sku: string;
  status: string;
  displayOrder: number;
}

export interface PosModifier {
  id: string;
  modifierGroupId: string;
  name: string;
  priceAdjustment: string;
  status: string;
}

export interface PosModifierGroup {
  id: string;
  name: string;
  selectionType: 'SINGLE' | 'MULTIPLE';
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  modifiers: PosModifier[];
}

export interface PosMenuItemPrice {
  id: string;
  menuItemId: string;
  variantId: string | null;
  outletId: string | null;
  price: string;
  currency: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  status: string;
}

export interface PosMenuItemOptions {
  variants: PosMenuItemVariant[];
  modifierGroups: PosModifierGroup[];
  prices: PosMenuItemPrice[];
  pricingMode: 'COMMON_WITH_OVERRIDES' | 'INDEPENDENT_OUTLET';
}

export interface OrderListFilters {
  page?: number;
  pageSize?: number;
  status?: OrderStatus;
  orderType?: OrderType;
  fromDate?: string;
  toDate?: string;
  search?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'orderNumber' | 'status' | 'orderType' | 'source';
  sortOrder?: 'asc' | 'desc';
}

export interface UpdateOrderInput {
  notes?: string;
  orderType?: OrderType;
  items?: Array<{
    menuItemId: string;
    quantity: number;
    notes?: string | null;
    displayOrder?: number;
    modifiers?: Array<{ modifierId: string; quantity?: number }>;
  }>;
}

export interface CreatePosOrder {
  orderType: Extract<OrderType, 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>;
  items: Array<{
    menuItemId: string;
    quantity: number;
    variantId?: string;
    modifiers?: Array<{ modifierId: string; quantity?: number }>;
  }>;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly api = inject(ApiClientService);
  private readonly tenant = inject(TenantContextService);

  listOrders(filters: OrderListFilters = {}): Observable<PagedResponse<Order>> {
    const context = this.tenant.context();
    if (!context.restaurantId) return throwError(() => new Error('Select an authorized restaurant before viewing orders.'));
    return this.api.getPage<Order>('orders', {
      ...filters,
      restaurantId: context.restaurantId,
      outletId: context.outletId ?? undefined,
      sortBy: filters.sortBy ?? 'createdAt',
      sortOrder: filters.sortOrder ?? 'desc',
    });
  }

  getOrder(id: string): Observable<Order> {
    return this.api.get<Order>(`orders/${encodeURIComponent(id)}`).pipe(map(({ data }) => data));
  }

  listPosMenuItems(): Observable<PosMenuItem[]> {
    const context = this.tenant.context();
    if (!context.restaurantId) return throwError(() => new Error('Select an authorized restaurant before opening POS.'));
    const query = {
      restaurantId: context.restaurantId,
      status: 'ACTIVE',
      isAvailable: true,
      pageSize: 100,
      sortBy: 'displayOrder',
      sortOrder: 'asc',
    } as const;
    return this.api.getPage<PosMenuItem>('menu-items', { ...query, page: 1 }).pipe(
      expand((page) => page.pagination.page < page.pagination.totalPages
        ? this.api.getPage<PosMenuItem>('menu-items', { ...query, page: page.pagination.page + 1 })
        : EMPTY),
      reduce((items, page) => [...items, ...page.data], [] as PosMenuItem[]),
    );
  }

  getPosItemOptions(menuItemId: string): Observable<PosMenuItemOptions> {
    const context = this.tenant.context();
    if (!context.restaurantId) return throwError(() => new Error('Select an authorized restaurant before configuring an order item.'));
    return this.api.get<PosMenuItemOptions>(`menu-items/${encodeURIComponent(menuItemId)}/pos-options`)
      .pipe(map(({ data }) => data));
  }

  createPosOrder(input: CreatePosOrder, idempotencyKey: string): Observable<Order> {
    const context = this.tenant.context();
    if (!context.organizationId || !context.workspaceId || !context.restaurantId) {
      return throwError(() => new Error('Select an authorized restaurant before creating an order.'));
    }
    const body = {
      organizationId: context.organizationId,
      workspaceId: context.workspaceId,
      restaurantId: context.restaurantId,
      outletId: context.outletId,
      orderType: input.orderType,
      source: 'POS' as const,
      items: input.items,
      discounts: [],
      payments: [],
    };
    return this.api.post<Order>('orders', body, new HttpHeaders({ 'Idempotency-Key': idempotencyKey }))
      .pipe(map(({ data }) => data));
  }

  updateOrder(id: string, input: UpdateOrderInput): Observable<Order> {
    return this.api.patch<Order>(`orders/${encodeURIComponent(id)}`, input)
      .pipe(map(({ data }) => data));
  }

  placeOrder(id: string): Observable<Order> {
    return this.api.post<Order>(`orders/${encodeURIComponent(id)}/place`, {})
      .pipe(map(({ data }) => data));
  }

  confirmOrder(id: string): Observable<Order> {
    return this.api.post<Order>(`orders/${encodeURIComponent(id)}/confirm`, {})
      .pipe(map(({ data }) => data));
  }

  cancelOrder(id: string, reason: string): Observable<Order> {
    return this.api.post<Order>(`orders/${encodeURIComponent(id)}/cancel`, { toStatus: 'CANCELLED', reason })
      .pipe(map(({ data }) => data));
  }

  transitionOrder(id: string, toStatus: OrderStatus): Observable<Order> {
    return this.api.post<Order>(`orders/${encodeURIComponent(id)}/status`, { toStatus })
      .pipe(map(({ data }) => data));
  }
}
