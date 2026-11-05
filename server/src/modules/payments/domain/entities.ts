import { Transaction } from 'sequelize';
import { Outlet, Restaurant } from '../../tenancy/domain/entities';
import { Order } from '../../orders/domain/entities';

export type UUID = string;
export type PaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'WALLET' | 'BANK_TRANSFER' | 'OTHER';
export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'CAPTURED' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'FAILED' | 'CANCELLED';
export type RefundStatus = 'PENDING' | 'PROCESSED' | 'FAILED' | 'CANCELLED';
export type NumberResetFrequency = 'NEVER' | 'DAILY' | 'MONTHLY' | 'YEARLY';

export interface BaseEntity { id: UUID; createdAt: Date; updatedAt: Date; }
export interface Payment extends BaseEntity {
  organizationId: UUID; workspaceId: UUID; restaurantId: UUID; outletId: UUID; orderId: UUID; paymentNumber: string;
  status: PaymentStatus; paymentMethod: PaymentMethod; currency: string; amount: string; tipAmount: string; totalAmount: string;
  receivedAmount: string; changeAmount: string; reference?: string | null; notes?: string | null; processedAt?: Date | null;
  createdByUserId: UUID; updatedByUserId: UUID;
}
export interface PaymentStatusHistory { id: UUID; paymentId: UUID; previousStatus?: PaymentStatus | null; newStatus: PaymentStatus; changedByUserId?: UUID | null; reason?: string | null; requestId?: string | null; createdAt: Date; }
export interface PaymentAllocation { id: UUID; paymentId: UUID; orderId: UUID; allocatedAmount: string; createdAt: Date; }
export interface Refund extends BaseEntity {
  organizationId: UUID; workspaceId: UUID; restaurantId: UUID; outletId: UUID; paymentId: UUID; orderId: UUID; refundNumber: string; status: RefundStatus; amount: string; reason: string; reference?: string | null; createdByUserId: UUID; processedAt?: Date | null;
}

export interface OrderPaymentFinancialDisposition {
  mode: 'NOT_APPLICABLE' | 'MANUAL';
  payments: Array<Payment & {
    refundableAmount: string;
    pendingRefundAmount: string;
    processedRefundAmount: string;
    refunds: Refund[];
  }>;
  totals: {
    capturedAmount: string;
    pendingRefundAmount: string;
    processedRefundAmount: string;
    refundableAmount: string;
  };
}

export interface RequestActorContext { organizationId?: UUID | null; workspaceId?: UUID | null; restaurantId?: UUID | null; outletId?: UUID | null; authenticatedUserId?: UUID | null; sessionId?: UUID | null; requestId?: string | null; ipAddress?: string | null; userAgent?: string | null; }
export interface CreatePaymentInput { organizationId: UUID; workspaceId: UUID; restaurantId: UUID; outletId: UUID; orderId: UUID; paymentMethod: PaymentMethod; currency: string; amount: string; tipAmount?: string | null; receivedAmount?: string | null; reference?: string | null; notes?: string | null; idempotencyKey?: string | null; }
export interface UpdatePaymentInput { paymentMethod?: PaymentMethod; currency?: string; amount?: string; tipAmount?: string | null; receivedAmount?: string | null; reference?: string | null; notes?: string | null; }
export interface TransitionPaymentInput { toStatus: PaymentStatus; reason?: string | null; idempotencyKey?: string | null; }
export interface CapturePaymentInput { reference?: string | null; idempotencyKey?: string | null; }
export interface CancelPaymentInput { reason: string; idempotencyKey?: string | null; }
export interface ListPaymentsQuery { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; restaurantId?: UUID; outletId?: UUID; orderId?: UUID; status?: PaymentStatus | string; paymentMethod?: PaymentMethod | string; fromDate?: string; toDate?: string; search?: string; }
export interface CreateRefundInput { organizationId: UUID; workspaceId: UUID; restaurantId: UUID; outletId: UUID; paymentId: UUID; orderId: UUID; amount: string; reason: string; reference?: string | null; idempotencyKey?: string | null; }
export interface ProcessRefundInput { idempotencyKey?: string | null; }
export interface CancelRefundInput { reason?: string | null; idempotencyKey?: string | null; }
export interface ListRefundsQuery { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; restaurantId?: UUID; outletId?: UUID; orderId?: UUID; paymentId?: UUID; status?: RefundStatus | string; fromDate?: string; toDate?: string; search?: string; }
export interface PaymentNumberCounterInput { restaurantId: UUID; outletId?: UUID | null; resetFrequency: NumberResetFrequency | string; periodKey: string; prefix: string; startingNumber: number; }
export interface PaymentIdempotencyRecord { id: UUID; requestHash: string; responsePayload: unknown | null; paymentId?: UUID | null; refundId?: UUID | null; }
export interface PaymentPagedResult<T> { data: T[]; pagination: { page: number; pageSize: number; total: number; totalPages: number; }; }
export interface PaymentSettingsLookup { findRestaurantSettings(restaurantId: UUID, transaction?: Transaction | null): Promise<{ timezone?: string | null; orderNumberConfiguration?: { prefix: string; startingNumber: number; resetFrequency: NumberResetFrequency; } | null; currency?: string | null; } | null>; findOutletSettings(outletId: UUID, transaction?: Transaction | null): Promise<{ timezone?: string | null; orderNumberConfiguration?: { prefix: string; startingNumber: number; resetFrequency: NumberResetFrequency; } | null; currency?: string | null; } | null>; }
export interface PaymentScopeLookup { findRestaurantById(id: UUID, transaction?: Transaction | null): Promise<Restaurant | null>; findOutletById(id: UUID, transaction?: Transaction | null): Promise<Outlet | null>; }
export interface PaymentOrderLookup { findById(id: UUID): Promise<Order | null>; }