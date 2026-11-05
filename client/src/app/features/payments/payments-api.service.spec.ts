import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { PaymentsApiService } from './payments-api.service';

describe('PaymentsApiService', () => {
  const context = signal({
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
  });
  let service: PaymentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'https://api.example.test/api/v1' },
        { provide: TenantContextService, useValue: { context } },
      ],
    });
    service = TestBed.inject(PaymentsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests only the selected restaurant/outlet and keeps server pagination and ordering', async () => {
    const page = firstValueFrom(service.listPayments({ page: 2, pageSize: 20, status: 'CAPTURED' }));
    const request = http.expectOne((candidate) =>
      candidate.url === 'https://api.example.test/api/v1/payments' &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '20' &&
      candidate.params.get('status') === 'CAPTURED' &&
      candidate.params.get('restaurantId') === 'restaurant-1' &&
      candidate.params.get('outletId') === 'outlet-1' &&
      candidate.params.get('sortBy') === 'createdAt' &&
      candidate.params.get('sortOrder') === 'desc');
    request.flush({
      data: [],
      pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
    });
    expect((await page).pagination.totalPages).toBe(2);
  });

  it('deduplicates concurrent identical list requests', async () => {
    const first = firstValueFrom(service.listRefunds({ page: 1, pageSize: 20, status: 'PENDING' }));
    const second = firstValueFrom(service.listRefunds({ page: 1, pageSize: 20, status: 'PENDING' }));
    const request = http.expectOne((candidate) => candidate.url.endsWith('/payments/refunds'));
    request.flush({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } });
    const results = await Promise.all([first, second]);
    expect(results[0].data).toEqual([]);
    http.expectNone((candidate) => candidate.url.endsWith('/payments/refunds'));
  });

  it('uses raw detail/process responses and sends a single idempotency key for manual processing', async () => {
    const payment = firstValueFrom(service.getPayment('payment-1'));
    http.expectOne('https://api.example.test/api/v1/payments/payment-1').flush({
      id: 'payment-1',
      paymentNumber: 'PAY-0001',
    });
    expect((await payment).paymentNumber).toBe('PAY-0001');

    const processing = firstValueFrom(service.processRefund('refund-1'));
    const request = http.expectOne('https://api.example.test/api/v1/payments/refunds/refund-1/process');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({});
    expect(request.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/i);
    request.flush({ id: 'refund-1', status: 'PROCESSED' });
    expect((await processing).status).toBe('PROCESSED');
  });
});
