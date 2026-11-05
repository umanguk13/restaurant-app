import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { combineLatest, forkJoin, of, switchMap } from 'rxjs';
import { ApiError, normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import {
  Payment,
  PaymentMethod,
  PaymentStatus,
  PaymentStatusHistory,
  PaymentsApiService,
  Refund,
  RefundStatus,
} from './payments-api.service';

type PageState = 'idle' | 'loading' | 'ready' | 'error' | 'forbidden' | 'unauthorized';
type PaymentsView = 'payments' | 'payment-detail' | 'refunds' | 'refund-detail';

interface PaymentDetail {
  payment: Payment;
  history: PaymentStatusHistory[];
  refunds: Refund[];
  refundsPagination: { page: number; pageSize: number; total: number; totalPages: number };
}

interface RefundDetail {
  refund: Refund;
  payment: Payment | null;
  paymentHistory: PaymentStatusHistory[];
}

@Component({
  selector: 'app-payments-ux',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive],
  templateUrl: './payments-ux.component.html',
  styleUrl: './payments-ux.component.scss',
})
export class PaymentsUxComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly paymentsApi = inject(PaymentsApiService);
  private readonly tenant = inject(TenantContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly auth = inject(AuthService);
  private requestGeneration = 0;
  view: PaymentsView = 'payments';
  private activeId: string | null = null;
  private paymentFilterId: string | undefined;

  readonly payments = signal<Payment[]>([]);
  readonly refunds = signal<Refund[]>([]);
  readonly paymentDetail = signal<PaymentDetail | null>(null);
  readonly refundDetail = signal<RefundDetail | null>(null);
  readonly pagination = signal({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  readonly listState = signal<PageState>('idle');
  readonly detailState = signal<PageState>('idle');
  readonly listError = signal<string | null>(null);
  readonly detailError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly actionMessage = signal<string | null>(null);
  readonly searchDraft = signal('');
  readonly search = signal('');
  readonly paymentStatusFilter = signal<PaymentStatus | ''>('');
  readonly paymentMethodFilter = signal<PaymentMethod | ''>('');
  readonly refundStatusFilter = signal<RefundStatus | ''>('');
  readonly processConfirmationVisible = signal(false);
  readonly processPending = signal(false);
  readonly canReadRefunds = computed(() => this.capabilities.can({
    domain: 'refunds',
    action: 'READ',
    scope: 'RESTAURANT',
  }));
  readonly canProcessSelectedRefund = computed(() => {
    const refund = this.refundDetail()?.refund;
    return !!refund && refund.status === 'PENDING' &&
      this.capabilities.can({ domain: 'refunds', action: 'PROCESS', scope: 'RESTAURANT' });
  });

  readonly paymentStatuses: PaymentStatus[] = [
    'PENDING', 'AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED', 'CANCELLED',
  ];
  readonly paymentMethods: PaymentMethod[] = ['CASH', 'CARD', 'UPI', 'WALLET', 'BANK_TRANSFER', 'OTHER'];
  readonly refundStatuses: RefundStatus[] = ['PENDING', 'PROCESSED', 'FAILED', 'CANCELLED'];

  ngOnInit(): void {
    combineLatest([this.route.data, this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([data, params, query]) => {
        this.view = isPaymentsView(data['paymentsView']) ? data['paymentsView'] : 'payments';
        this.activeId = params.get('id');
        this.paymentFilterId = query.get('paymentId') ?? undefined;
        this.searchDraft.set(this.search());
        this.loadCurrentView();
      });

    this.tenant.contextChanged$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.clearWorkspace();
        this.loadCurrentView();
      });

    this.auth.sessionChanges$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((change) => {
        if (change === 'loggedOut') this.clearWorkspace();
      });
  }

  applyFilters(): void {
    this.search.set(this.searchDraft().trim());
    this.pagination.update((current) => ({ ...current, page: 1 }));
    this.loadCurrentView();
  }

  setPaymentStatus(value: string): void {
    this.paymentStatusFilter.set(isPaymentStatus(value) ? value : '');
    this.resetPageAndLoad();
  }

  setPaymentMethod(value: string): void {
    this.paymentMethodFilter.set(isPaymentMethod(value) ? value : '');
    this.resetPageAndLoad();
  }

  setRefundStatus(value: string): void {
    this.refundStatusFilter.set(isRefundStatus(value) ? value : '');
    this.resetPageAndLoad();
  }

  previousPage(): void {
    if (this.pagination().page <= 1 || this.listState() === 'loading') return;
    this.pagination.update((current) => ({ ...current, page: current.page - 1 }));
    this.loadCurrentView();
  }

  nextPage(): void {
    const current = this.pagination();
    if (current.page >= current.totalPages || this.listState() === 'loading') return;
    this.pagination.update((page) => ({ ...page, page: page.page + 1 }));
    this.loadCurrentView();
  }

  previousPaymentRefundPage(): void {
    const detail = this.paymentDetail();
    if (!detail || detail.refundsPagination.page <= 1) return;
    this.loadPaymentDetail(detail.payment.id, detail.refundsPagination.page - 1);
  }

  nextPaymentRefundPage(): void {
    const detail = this.paymentDetail();
    if (!detail || detail.refundsPagination.page >= detail.refundsPagination.totalPages) return;
    this.loadPaymentDetail(detail.payment.id, detail.refundsPagination.page + 1);
  }

  retry(): void {
    this.loadCurrentView();
  }

  requestProcessConfirmation(): void {
    if (!this.canProcessSelectedRefund() || this.processPending()) return;
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.processConfirmationVisible.set(true);
  }

  cancelProcessConfirmation(): void {
    if (!this.processPending()) this.processConfirmationVisible.set(false);
  }

  processRefund(): void {
    const detail = this.refundDetail();
    if (!detail || !this.canProcessSelectedRefund() || this.processPending() ||
        !this.processConfirmationVisible()) return;

    const refundId = detail.refund.id;
    const generation = this.requestGeneration;
    this.processPending.set(true);
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.processConfirmationVisible.set(false);
    this.paymentsApi.processRefund(refundId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          if (generation !== this.requestGeneration) return;
          if (updated.status === 'PROCESSED') {
            this.actionMessage.set('Manual refund marked processed in this application. No payment provider confirmed a monetary return.');
          }
          this.loadRefundDetail(refundId, true);
        },
        error: (error: unknown) => {
          if (generation !== this.requestGeneration) return;
          const normalized = normalizeApiError(error);
          this.actionError.set(normalized.status === 403
            ? 'Your refund processing permission was denied or revoked. Authorization is being refreshed.'
            : normalized.userMessage);
          if (normalized.status === 403) {
            this.capabilities.refresh()
              .pipe(takeUntilDestroyed(this.destroyRef))
              .subscribe();
          }
          if (normalized.status === 409) this.loadRefundDetail(refundId, true);
          this.processPending.set(false);
        },
      });
  }

  formatAmount(amount: string | null | undefined, currency?: string | null): string {
    return `${currency ? `${currency} ` : ''}${amount ?? '—'}`;
  }

  statusClass(status: string): string {
    switch (status) {
      case 'CAPTURED':
      case 'PARTIALLY_REFUNDED':
      case 'PROCESSED':
        return 'status-good';
      case 'PENDING':
      case 'AUTHORIZED':
        return 'status-pending';
      case 'FAILED':
      case 'CANCELLED':
        return 'status-bad';
      default:
        return 'status-neutral';
    }
  }

  returnToList(): void {
    void this.router.navigateByUrl(this.view === 'refund-detail' ? '/payments/refunds' : '/payments');
  }

  private resetPageAndLoad(): void {
    this.pagination.update((current) => ({ ...current, page: 1 }));
    this.loadCurrentView();
  }

  private loadCurrentView(): void {
    if (this.auth.status() !== 'authenticated') {
      this.clearWorkspace();
      return;
    }
    if (!this.tenant.context().restaurantId) {
      this.listState.set('error');
      this.detailState.set('error');
      this.listError.set('Select an authorized restaurant context to view payments and refunds.');
      this.detailError.set('Select an authorized restaurant context to view payments and refunds.');
      return;
    }

    switch (this.view) {
      case 'payment-detail':
        if (this.activeId) this.loadPaymentDetail(this.activeId);
        return;
      case 'refund-detail':
        if (this.activeId) this.loadRefundDetail(this.activeId);
        return;
      case 'refunds':
        if (this.canReadRefunds()) this.loadRefundList();
        else {
          this.listState.set('forbidden');
          this.listError.set('Your account does not have refund read access in this context.');
        }
        return;
      default:
        this.loadPaymentList();
    }
  }

  private loadPaymentList(): void {
    const generation = ++this.requestGeneration;
    const page = this.pagination().page;
    this.listState.set('loading');
    this.listError.set(null);
    this.paymentsApi.listPayments({
      page,
      pageSize: this.pagination().pageSize,
      search: this.search() || undefined,
      status: this.paymentStatusFilter() || undefined,
      paymentMethod: this.paymentMethodFilter() || undefined,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (generation !== this.requestGeneration) return;
        this.payments.set(result.data);
        this.pagination.set(result.pagination);
        this.listState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.requestGeneration) return;
        this.applyListError(error);
      },
    });
  }

  private loadRefundList(): void {
    const generation = ++this.requestGeneration;
    this.listState.set('loading');
    this.listError.set(null);
    this.paymentsApi.listRefunds({
      page: this.pagination().page,
      pageSize: this.pagination().pageSize,
      search: this.search() || undefined,
      status: this.refundStatusFilter() || undefined,
      paymentId: this.paymentFilterId,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (generation !== this.requestGeneration) return;
        this.refunds.set(result.data);
        this.pagination.set(result.pagination);
        this.listState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.requestGeneration) return;
        this.applyListError(error);
      },
    });
  }

  private loadPaymentDetail(id: string, refundPage = 1): void {
    const generation = ++this.requestGeneration;
    this.detailState.set('loading');
    this.detailError.set(null);
    this.paymentDetail.set(null);
    const relatedRefunds$ = this.canReadRefunds()
      ? this.paymentsApi.listRefunds({ page: refundPage, pageSize: 20, paymentId: id })
      : of({ data: [] as Refund[], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } });
    forkJoin({
      payment: this.paymentsApi.getPayment(id),
      history: this.paymentsApi.getPaymentHistory(id),
      refunds: relatedRefunds$,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ payment, history, refunds }) => {
        if (generation !== this.requestGeneration) return;
        this.paymentDetail.set({
          payment,
          history,
          refunds: refunds.data,
          refundsPagination: refunds.pagination,
        });
        this.detailState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.requestGeneration) return;
        this.applyDetailError(error);
      },
    });
  }

  private loadRefundDetail(id: string, keepActionMessage = false): void {
    const generation = ++this.requestGeneration;
    this.detailState.set('loading');
    this.detailError.set(null);
    this.refundDetail.set(null);
    if (!keepActionMessage) {
      this.actionError.set(null);
      this.actionMessage.set(null);
    }
    this.paymentsApi.getRefund(id).pipe(
      switchMap((refund) => {
        const canReadPayment = this.capabilities.can({
          domain: 'payments',
          action: 'READ',
          scope: 'RESTAURANT',
        });
        return forkJoin({
          refund: of(refund),
          payment: canReadPayment ? this.paymentsApi.getPayment(refund.paymentId) : of(null),
          history: canReadPayment
            ? this.paymentsApi.getPaymentHistory(refund.paymentId)
            : of([] as PaymentStatusHistory[]),
        });
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ refund, payment, history }) => {
        if (generation !== this.requestGeneration) return;
        this.refundDetail.set({ refund, payment, paymentHistory: history });
        this.detailState.set('ready');
        this.processPending.set(false);
      },
      error: (error: unknown) => {
        if (generation !== this.requestGeneration) return;
        this.applyDetailError(error);
        this.processPending.set(false);
      },
    });
  }

  private applyListError(error: unknown): void {
    const normalized = normalizeApiError(error);
    this.listState.set(stateFromError(normalized));
    this.listError.set(normalized.userMessage);
  }

  private applyDetailError(error: unknown): void {
    const normalized = normalizeApiError(error);
    this.detailState.set(stateFromError(normalized));
    this.detailError.set(normalized.userMessage);
  }

  private clearWorkspace(): void {
    this.requestGeneration += 1;
    this.payments.set([]);
    this.refunds.set([]);
    this.paymentDetail.set(null);
    this.refundDetail.set(null);
    this.pagination.set({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
    this.listState.set('idle');
    this.detailState.set('idle');
    this.listError.set(null);
    this.detailError.set(null);
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.processConfirmationVisible.set(false);
    this.processPending.set(false);
  }
}

function stateFromError(error: ApiError): PageState {
  if (error.status === 401) return 'unauthorized';
  if (error.status === 403) return 'forbidden';
  return 'error';
}

function isPaymentsView(value: unknown): value is PaymentsView {
  return value === 'payments' || value === 'payment-detail' ||
    value === 'refunds' || value === 'refund-detail';
}

function isPaymentStatus(value: string): value is PaymentStatus {
  return ['PENDING', 'AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED', 'CANCELLED'].includes(value);
}

function isPaymentMethod(value: string): value is PaymentMethod {
  return ['CASH', 'CARD', 'UPI', 'WALLET', 'BANK_TRANSFER', 'OTHER'].includes(value);
}

function isRefundStatus(value: string): value is RefundStatus {
  return ['PENDING', 'PROCESSED', 'FAILED', 'CANCELLED'].includes(value);
}
