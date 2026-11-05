import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { ApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { AuthService } from '../../core/services/auth.service';
import { TenantContext, TenantContextService } from '../../core/services/tenant-context.service';
import { PaymentsApiService, Payment, PaymentStatusHistory, Refund } from './payments-api.service';
import { PaymentsUxComponent } from './payments-ux.component';

describe('PaymentsUxComponent', () => {
  const tenantContext = signal<TenantContext>({
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
  });
  const routeData = new BehaviorSubject<Record<string, unknown>>({ paymentsView: 'payments' });
  const routeParams = new BehaviorSubject(convertToParamMap({}));
  const routeQuery = new BehaviorSubject(convertToParamMap({}));
  const sessionChanges = new Subject<'authenticated' | 'loggedOut'>();
  const contextChanges = new Subject<TenantContext>();
  let fixture: ComponentFixture<PaymentsUxComponent>;
  let api: jasmine.SpyObj<PaymentsApiService>;
  let capabilityService: jasmine.SpyObj<CapabilityService>;
  let processAllowed: ReturnType<typeof signal<boolean>>;

  const pendingRefund: Refund = {
    id: 'refund-1',
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
    paymentId: 'payment-1',
    orderId: 'order-1',
    refundNumber: 'REF-0001',
    status: 'PENDING',
    amount: '25.00',
    reason: 'Order void',
    reference: null,
    createdByUserId: 'user-1',
    processedAt: null,
    createdAt: '2026-10-13T10:00:00.000Z',
    updatedAt: '2026-10-13T10:00:00.000Z',
  };
  const payment: Payment = {
    id: 'payment-1',
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
    orderId: 'order-1',
    paymentNumber: 'PAY-0001',
    status: 'CAPTURED',
    paymentMethod: 'CARD',
    currency: 'USD',
    amount: '25.00',
    tipAmount: '0.00',
    totalAmount: '25.00',
    receivedAmount: '25.00',
    changeAmount: '0.00',
    reference: null,
    notes: null,
    processedAt: null,
    createdAt: '2026-10-13T10:00:00.000Z',
    updatedAt: '2026-10-13T10:00:00.000Z',
  };
  const paymentHistory: PaymentStatusHistory[] = [];

  beforeEach(() => {
    tenantContext.set({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    });
    routeData.next({ paymentsView: 'payments' });
    routeParams.next(convertToParamMap({}));
    routeQuery.next(convertToParamMap({}));
    sessionChanges.next('authenticated');
    processAllowed = signal(true);
    api = jasmine.createSpyObj<PaymentsApiService>('PaymentsApiService', [
      'listPayments',
      'listRefunds',
      'getPayment',
      'getPaymentHistory',
      'getRefund',
      'processRefund',
    ]);
    api.listPayments.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    }));
    api.listRefunds.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    }));
    api.getPayment.and.returnValue(of(payment));
    api.getPaymentHistory.and.returnValue(of(paymentHistory));
    api.getRefund.and.returnValue(of(pendingRefund));
    api.processRefund.and.returnValue(of({ ...pendingRefund, status: 'PROCESSED' }));
    capabilityService = jasmine.createSpyObj<CapabilityService>('CapabilityService', ['can', 'refresh']);
    capabilityService.can.and.callFake((capability) =>
      capability.action !== 'PROCESS' || processAllowed());
    capabilityService.refresh.and.returnValue(of(true));
    TestBed.configureTestingModule({
      imports: [PaymentsUxComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { data: routeData, paramMap: routeParams, queryParamMap: routeQuery } },
        { provide: PaymentsApiService, useValue: api },
        { provide: CapabilityService, useValue: capabilityService },
        { provide: TenantContextService, useValue: { context: tenantContext, contextChanged$: contextChanges } },
        { provide: AuthService, useValue: { status: signal('authenticated'), sessionChanges$: sessionChanges } },
      ],
    });
    fixture = TestBed.createComponent(PaymentsUxComponent);
    fixture.detectChanges();
  });

  it('loads a server-paginated payment list and displays the API empty state', () => {
    expect(api.listPayments).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      search: undefined,
      status: undefined,
      paymentMethod: undefined,
    });
    expect(fixture.nativeElement.textContent).toContain('No payments found');
  });

  it('loads persisted payment details and related refund records on the payment route', () => {
    routeData.next({ paymentsView: 'payment-detail' });
    routeParams.next(convertToParamMap({ id: 'payment-1' }));
    fixture.detectChanges();
    expect(api.getPayment).toHaveBeenCalledWith('payment-1');
    expect(api.listRefunds).toHaveBeenCalledWith({ page: 1, pageSize: 20, paymentId: 'payment-1' });
    expect(fixture.nativeElement.textContent).toContain('PAY-0001');
  });

  it('requires confirmation and prevents a second manual processing submission', () => {
    const response = new Subject<Refund>();
    const processedRefund = { ...pendingRefund, status: 'PROCESSED' as const };
    api.getRefund.and.returnValues(of(pendingRefund), of(processedRefund));
    api.processRefund.and.returnValue(response.asObservable());
    routeData.next({ paymentsView: 'refund-detail' });
    routeParams.next(convertToParamMap({ id: 'refund-1' }));
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.canProcessSelectedRefund()).toBeTrue();
    component.requestProcessConfirmation();
    expect(component.processConfirmationVisible()).toBeTrue();
    component.processRefund();
    component.processRefund();
    expect(api.processRefund).toHaveBeenCalledTimes(1);
    expect(component.processPending()).toBeTrue();

    response.next({ ...pendingRefund, status: 'PROCESSED' });
    response.complete();
    expect(api.getRefund).toHaveBeenCalledTimes(2);
    expect(component.refundDetail()?.refund.status).toBe('PROCESSED');
    expect(component.actionMessage()).toContain('No payment provider confirmed');
  });

  it('hides processing for a denied capability and refreshes capabilities after a 403', () => {
    routeData.next({ paymentsView: 'refund-detail' });
    routeParams.next(convertToParamMap({ id: 'refund-1' }));
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.requestProcessConfirmation();
    api.processRefund.and.callFake(() => {
      processAllowed.set(false);
      return throwError(() => new ApiError(403, 'FORBIDDEN', 'Denied'));
    });
    component.processRefund();
    expect(capabilityService.refresh).toHaveBeenCalledTimes(1);
    expect(component.canProcessSelectedRefund()).toBeFalse();
    expect(component.actionError()).toContain('denied or revoked');
  });

  it('clears sensitive payment and refund data on logout', () => {
    componentLoadedPayment();
    sessionChanges.next('loggedOut');
    expect(fixture.componentInstance.payments()).toEqual([]);
    expect(fixture.componentInstance.paymentDetail()).toBeNull();
    expect(fixture.componentInstance.refundDetail()).toBeNull();
  });

  it('clears old outlet data and ignores an in-flight response after context changes', () => {
    const staleResponse = new Subject<{ data: Payment[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>();
    const currentResponse = new Subject<{ data: Payment[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>();
    api.listPayments.and.returnValues(
      staleResponse.asObservable(),
      currentResponse.asObservable(),
    );
    fixture.componentInstance.retry();
    tenantContext.set({ ...tenantContext(), outletId: 'outlet-2' });
    contextChanges.next(tenantContext());
    expect(fixture.componentInstance.payments()).toEqual([]);

    const outletTwoPayment = { ...payment, id: 'payment-outlet-2', outletId: 'outlet-2' };
    currentResponse.next({
      data: [outletTwoPayment],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    staleResponse.next({
      data: [payment],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    expect(fixture.componentInstance.payments()).toEqual([outletTwoPayment]);
  });

  function componentLoadedPayment(): void {
    routeData.next({ paymentsView: 'payment-detail' });
    routeParams.next(convertToParamMap({ id: 'payment-1' }));
    fixture.detectChanges();
  }
});
