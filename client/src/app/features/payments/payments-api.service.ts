import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, finalize, shareReplay, throwError } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';

export type PaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'WALLET' | 'BANK_TRANSFER' | 'OTHER';
export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'CAPTURED' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'FAILED' | 'CANCELLED';
export type RefundStatus = 'PENDING' | 'PROCESSED' | 'FAILED' | 'CANCELLED';

export interface Payment {
  id: string;
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId: string;
  orderId: string;
  paymentNumber: string;
  status: PaymentStatus;
  paymentMethod: PaymentMethod;
  currency: string;
  amount: string;
  tipAmount: string;
  totalAmount: string;
  receivedAmount: string;
  changeAmount: string;
  reference: string | null;
  notes: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Refund {
  id: string;
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId: string;
  paymentId: string;
  orderId: string;
  refundNumber: string;
  status: RefundStatus;
  amount: string;
  reason: string;
  reference: string | null;
  createdByUserId: string;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentStatusHistory {
  id: string;
  paymentId: string;
  previousStatus: PaymentStatus | null;
  newStatus: PaymentStatus;
  changedByUserId: string | null;
  reason: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface PaymentsListQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: PaymentStatus;
  paymentMethod?: PaymentMethod;
}

export interface RefundsListQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: RefundStatus;
  paymentId?: string;
}

@Injectable({ providedIn: 'root' })
export class PaymentsApiService {
  private readonly api = inject(ApiClientService);
  private readonly tenant = inject(TenantContextService);
  private readonly inFlight = new Map<string, Observable<unknown>>();

  listPayments(query: PaymentsListQuery): Observable<PagedResponse<Payment>> {
    const scope = this.listScope();
    const filters = { ...query, ...scope, sortBy: 'createdAt', sortOrder: 'desc' };
    return this.deduplicate(`payments:${JSON.stringify(filters)}`, () =>
      this.api.getPage<Payment>('payments', filters));
  }

  getPayment(id: string): Observable<Payment> {
    return this.deduplicate(`payment:${this.contextKey()}:${id}`, () =>
      this.api.getRaw<Payment>(`payments/${encodeURIComponent(id)}`));
  }

  getPaymentHistory(id: string): Observable<PaymentStatusHistory[]> {
    return this.deduplicate(`payment-history:${this.contextKey()}:${id}`, () =>
      this.api.getRaw<PaymentStatusHistory[]>(`payments/${encodeURIComponent(id)}/status-history`));
  }

  listRefunds(query: RefundsListQuery): Observable<PagedResponse<Refund>> {
    const scope = this.listScope();
    const filters = { ...query, ...scope, sortBy: 'createdAt', sortOrder: 'desc' };
    return this.deduplicate(`refunds:${JSON.stringify(filters)}`, () =>
      this.api.getPage<Refund>('payments/refunds', filters));
  }

  getRefund(id: string): Observable<Refund> {
    return this.deduplicate(`refund:${this.contextKey()}:${id}`, () =>
      this.api.getRaw<Refund>(`payments/refunds/${encodeURIComponent(id)}`));
  }

  processRefund(id: string): Observable<Refund> {
    const headers = new HttpHeaders({ 'Idempotency-Key': globalThis.crypto.randomUUID() });
    return this.api.postRaw<Refund>(
      `payments/refunds/${encodeURIComponent(id)}/process`,
      {},
      headers,
    );
  }

  private listScope(): { restaurantId: string; outletId?: string } {
    const context = this.tenant.context();
    if (!context.restaurantId) {
      throw new Error('Select an authorized restaurant before viewing payments or refunds.');
    }
    return {
      restaurantId: context.restaurantId,
      ...(context.outletId ? { outletId: context.outletId } : {}),
    };
  }

  private contextKey(): string {
    const context = this.tenant.context();
    return [context.organizationId, context.workspaceId, context.restaurantId, context.outletId].join(':');
  }

  private deduplicate<T>(key: string, request: () => Observable<T>): Observable<T> {
    const existing = this.inFlight.get(key) as Observable<T> | undefined;
    if (existing) return existing;

    const pending = request().pipe(
      finalize(() => this.inFlight.delete(key)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.inFlight.set(key, pending);
    return pending;
  }
}
