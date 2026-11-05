import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { KitchenService } from './kitchen.service';

describe('KitchenService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: KitchenService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        {
          provide: TenantContextService,
          useValue: {
            context: () => ({
              organizationId: 'organization-1',
              workspaceId: 'workspace-1',
              restaurantId: 'restaurant-1',
              outletId: 'outlet-1',
            }),
          },
        },
      ],
    });
    service = TestBed.inject(KitchenService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads paginated KOTs in the selected outlet and applies the station filter server-side', () => {
    let result: unknown;
    service.listKots('station-1').subscribe((tickets) => result = tickets);
    const listRequest = http.expectOne((request) => request.url === `${apiBaseUrl}/kots`);
    expect(listRequest.request.params.get('outletId')).toBe('outlet-1');
    expect(listRequest.request.params.get('restaurantId')).toBe('restaurant-1');
    expect(listRequest.request.params.get('stationId')).toBe('station-1');
    expect(listRequest.request.params.get('sortBy')).toBe('createdAt');
    listRequest.flush({
      data: [
        { id: 'kot-queued', status: 'QUEUED', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'kot-future', status: 'FUTURE_STATE', createdAt: '2026-01-02T00:00:00.000Z' },
      ],
      pagination: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
    });

    const detailRequests = http.match((request) => request.url.startsWith(`${apiBaseUrl}/kots/`));
    expect(detailRequests.length).toBe(2);
    for (const request of detailRequests) {
      request.flush({ data: { id: request.request.url.split('/').pop(), items: [] } });
    }
    expect(Array.isArray(result) ? result.length : 0).toBe(2);
  });

  it('creates a KOT with the existing idempotency contract and station assignments', () => {
    const input = {
      orderId: 'order-1',
      kitchenId: 'kitchen-1',
      items: [{ orderItemId: 'order-item-1', stationId: 'station-1', specialInstructions: 'No onions' }],
    };
    service.createKot(input, 'stable-kot-key').subscribe();
    const request = http.expectOne(`${apiBaseUrl}/kots`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('stable-kot-key');
    expect(request.request.body).toEqual(input);
    request.flush({ data: { id: 'kot-1', kotNumber: 'KOT-1', status: 'QUEUED' } });
  });

  it('voids a KOT through the existing reason-required idempotent endpoint', () => {
    service.voidKot('kot-1', 'Duplicate ticket', 'void-key').subscribe();
    const request = http.expectOne(`${apiBaseUrl}/kots/kot-1/void`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('void-key');
    expect(request.request.body).toEqual({ reason: 'Duplicate ticket' });
    request.flush({ data: { id: 'kot-1', status: 'VOIDED', voidReason: 'Duplicate ticket' } });
  });

  it('cancels a KOT through the existing idempotent status-transition endpoint', () => {
    service.transitionKot('kot-1', 'CANCELLED', 'cancel-key').subscribe();
    const request = http.expectOne(`${apiBaseUrl}/kots/kot-1/transition`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('cancel-key');
    expect(request.request.body).toEqual({ toStatus: 'CANCELLED' });
    request.flush({ data: { id: 'kot-1', status: 'CANCELLED' } });
  });
});
