import { Sequelize, Transaction } from 'sequelize';
import { Order } from '../../orders/domain/entities';
import { Outlet, Restaurant } from '../../tenancy/domain/entities';
import { Payment, PaymentAllocation, PaymentIdempotencyRecord, PaymentMethod, PaymentNumberCounterInput, PaymentPagedResult, PaymentScopeLookup, PaymentSettingsLookup, PaymentStatus, PaymentStatusHistory, CreatePaymentInput, UpdatePaymentInput, TransitionPaymentInput, CapturePaymentInput, CancelPaymentInput, Refund, CreateRefundInput, ProcessRefundInput, CancelRefundInput, ListPaymentsQuery, ListRefundsQuery, UUID } from './entities';

export interface PaymentRepository { findById(id: UUID, transaction?: Transaction | null): Promise<Payment | null>; findByNumber(restaurantId: UUID, paymentNumber: string, transaction?: Transaction | null): Promise<Payment | null>; list(query: ListPaymentsQuery): Promise<PaymentPagedResult<Payment>>; listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<Payment[]>; create(input: CreatePaymentInput & { paymentNumber: string; status: PaymentStatus; totalAmount: string; receivedAmount: string; changeAmount: string; createdByUserId: UUID; updatedByUserId: UUID; }, transaction: Transaction): Promise<Payment>; update(id: UUID, input: Partial<UpdatePaymentInput> & Partial<{ status: PaymentStatus; totalAmount: string; receivedAmount: string; changeAmount: string; processedAt: Date | null; updatedByUserId: UUID; }>, transaction: Transaction): Promise<Payment | null>; }
export interface PaymentStatusHistoryRepository { create(input: Omit<PaymentStatusHistory, 'id' | 'createdAt'>, transaction: Transaction): Promise<PaymentStatusHistory>; listByPayment(paymentId: UUID, transaction?: Transaction | null): Promise<PaymentStatusHistory[]>; }
export interface PaymentAllocationRepository { createMany(items: Array<Omit<PaymentAllocation, 'id' | 'createdAt'>>, transaction: Transaction): Promise<PaymentAllocation[]>; listByPayment(paymentId: UUID, transaction?: Transaction | null): Promise<PaymentAllocation[]>; }
export interface RefundRepository { findById(id: UUID, transaction?: Transaction | null): Promise<Refund | null>; findByNumber(restaurantId: UUID, refundNumber: string, transaction?: Transaction | null): Promise<Refund | null>; list(query: ListRefundsQuery): Promise<PaymentPagedResult<Refund>>; listByPayment(paymentId: UUID, transaction?: Transaction | null): Promise<Refund[]>; create(input: CreateRefundInput & { refundNumber: string; status: string; processedAt?: Date | null; createdByUserId: UUID; }, transaction: Transaction): Promise<Refund>; update(id: UUID, input: Partial<Refund> & Partial<{ status: string; processedAt: Date | null; }>, transaction: Transaction): Promise<Refund | null>; }
export interface PaymentNumberCounterRepository { allocateNextNumber(input: PaymentNumberCounterInput, transaction: Transaction): Promise<number>; }
export interface PaymentIdempotencyRepository { findByKey(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string }, transaction?: Transaction | null): Promise<PaymentIdempotencyRecord | null>; create(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; requestHash: string }, transaction: Transaction): Promise<PaymentIdempotencyRecord>; linkResult(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; paymentId?: UUID | null; refundId?: UUID | null; responsePayload: unknown }, transaction: Transaction): Promise<void>; }

export interface PaymentModuleDependencies {
  sequelize: Sequelize;
  orders: import('../../orders/domain/repositories').OrderRepository;
  payments: PaymentRepository;
  paymentStatusHistory: PaymentStatusHistoryRepository;
  paymentAllocations: PaymentAllocationRepository;
  refunds: RefundRepository;
  paymentCounters: PaymentNumberCounterRepository;
  refundCounters: PaymentNumberCounterRepository;
  idempotency: PaymentIdempotencyRepository;
  scopeLookup: PaymentScopeLookup;
  settings: PaymentSettingsLookup;
  audit: import('../../audit/application/audit-service').AuditService;
}

export interface PaymentCommandDependencies extends PaymentModuleDependencies {}