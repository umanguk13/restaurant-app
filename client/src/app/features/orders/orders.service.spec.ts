import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: OrdersService;
  let tenant: TenantContextService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
      ],
    });
    service = TestBed.inject(OrdersService);
    tenant = TestBed.inject(TenantContextService);
    http = TestBed.inject(HttpTestingController);
    tenant.initializeFromUser({
      id: 'user-1',
      organizationId: 'organization-1',
      email: 'user@example.test',
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
    });
    tenant.setWorkspaces([{
      id: 'workspace-1',
      organizationId: 'organization-1',
      name: 'Workspace',
      code: 'workspace-1',
      status: 'ACTIVE',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectWorkspace('workspace-1');
    tenant.setRestaurants([{
      id: 'restaurant-1',
      workspaceId: 'workspace-1',
      name: 'Restaurant',
      code: 'restaurant-1',
      status: 'ACTIVE',
      currency: 'USD',
      timeZone: 'UTC',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectRestaurant('restaurant-1');
    tenant.setOutlets([{
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
      name: 'Outlet',
      code: 'outlet-1',
      status: 'ACTIVE',
      timezone: 'UTC',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectOutlet('outlet-1');
  });

  afterEach(() => http.verify());

  it('loads POS menu items using only the selected restaurant context', () => {
    let result: unknown;
    service.listPosMenuItems().subscribe((items) => result = items);
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/menu-items` &&
      candidate.params.get('restaurantId') === 'restaurant-1' &&
      candidate.params.get('status') === 'ACTIVE' &&
      candidate.params.get('isAvailable') === 'true' &&
      candidate.params.get('pageSize') === '100',
    );
    request.flush({ data: [{ id: 'item-1', name: 'Meal' }], pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 } });
    expect(result).toEqual([{ id: 'item-1', name: 'Meal' }]);
  });

  it('loads all POS menu pages using the backend pagination contract', () => {
    let result: unknown;
    service.listPosMenuItems().subscribe((items) => result = items);
    const firstPage = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/menu-items` && candidate.params.get('page') === '1',
    );
    firstPage.flush({
      data: [{ id: 'item-1', name: 'Meal' }],
      pagination: { page: 1, pageSize: 100, total: 101, totalPages: 2 },
    });
    const secondPage = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/menu-items` && candidate.params.get('page') === '2',
    );
    secondPage.flush({
      data: [{ id: 'item-2', name: 'Soup' }],
      pagination: { page: 2, pageSize: 100, total: 101, totalPages: 2 },
    });

    expect(result).toEqual([
      { id: 'item-1', name: 'Meal' },
      { id: 'item-2', name: 'Soup' },
    ]);
  });

  it('creates a POS order with selected tenant context and idempotency header, without client pricing', () => {
    let result: unknown;
    service.createPosOrder({
      orderType: 'TAKEAWAY',
      items: [{ menuItemId: 'item-1', quantity: 2 }],
    }, 'stable-retry-key').subscribe((order) => result = order);
    const request = http.expectOne(`${apiBaseUrl}/orders`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('stable-retry-key');
    expect(request.request.body).toEqual({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderType: 'TAKEAWAY',
      source: 'POS',
      items: [{ menuItemId: 'item-1', quantity: 2 }],
      discounts: [],
      payments: [],
    });
    request.flush({ data: { id: 'order-1', grandTotal: '12.00' } });
    expect(result).toEqual({ id: 'order-1', grandTotal: '12.00' });
  });
});
