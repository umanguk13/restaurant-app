import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContext, TenantContextService } from '../../core/services/tenant-context.service';
import { RestaurantOutletAdminApiService } from './restaurant-outlet-admin-api.service';
import { ORGANIZATION_SCOPE_REQUEST } from '../../core/interceptors/http-context.tokens';
import { authInterceptor } from '../../core/interceptors/auth.interceptor';
import { AuthService } from '../../core/services/auth.service';
import { API_LOGGING_ENABLED } from '../../core/api/api-runtime.tokens';

describe('RestaurantOutletAdminApiService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  const context = signal<TenantContext>({
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
  });
  let service: RestaurantOutletAdminApiService;
  let http: HttpTestingController;
  const workspaces = [
    { id: 'workspace-1', organizationId: 'organization-1', status: 'ACTIVE' },
    { id: 'workspace-2', organizationId: 'organization-1', status: 'ACTIVE' },
    { id: 'foreign-workspace', organizationId: 'organization-2', status: 'ACTIVE' },
    { id: 'inactive-workspace', organizationId: 'organization-1', status: 'INACTIVE' },
  ];

  beforeEach(() => {
    context.set({
      organizationId: 'organization-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1', outletId: 'outlet-1',
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { getToken: () => 'test-access-token' } },
        { provide: API_LOGGING_ENABLED, useValue: false },
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        { provide: TenantContextService, useValue: { context, workspaces: () => workspaces } },
      ],
    });
    service = TestBed.inject(RestaurantOutletAdminApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists restaurants with the selected authorized hierarchy and pagination', async () => {
    const result = firstValueFrom(service.listRestaurants({
      page: 2,
      pageSize: 20,
      sortBy: 'name',
      sortOrder: 'asc',
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
    }));
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/restaurants` &&
      candidate.params.get('organizationId') === 'organization-1' &&
      candidate.params.get('workspaceId') === 'workspace-1' &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '20' &&
      candidate.params.get('sortBy') === 'name');
    request.flush({ data: [{ id: 'restaurant-1', workspaceId: 'workspace-1' }], pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 } });
    expect((await result).data[0].workspaceId).toBe('workspace-1');
  });

  it('uses canonical restaurant and outlet CRUD endpoints', async () => {
    const createRestaurant = firstValueFrom(service.createRestaurant({
      workspaceId: 'workspace-1',
      name: 'Persisted Restaurant',
      code: 'PERSISTED',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      locale: 'en-IN',
    }));
    const restaurantPost = http.expectOne(`${apiBaseUrl}/restaurants`);
    expect(restaurantPost.request.method).toBe('POST');
    expect(restaurantPost.request.body.workspaceId).toBe('workspace-1');
    restaurantPost.flush({ data: { id: 'restaurant-2', name: 'Persisted Restaurant', workspaceId: 'workspace-1' } });
    expect((await createRestaurant).data.id).toBe('restaurant-2');

    const restaurant = firstValueFrom(service.getRestaurant('restaurant-2'));
    http.expectOne(`${apiBaseUrl}/restaurants/restaurant-2`).flush({ data: { id: 'restaurant-2', name: 'Persisted Restaurant' } });
    expect((await restaurant).data.name).toBe('Persisted Restaurant');

    const updateRestaurant = firstValueFrom(service.updateRestaurant('restaurant-2', {
      name: 'Updated Restaurant',
      code: 'PERSISTED',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
    }));
    const restaurantPatch = http.expectOne(`${apiBaseUrl}/restaurants/restaurant-2`);
    expect(restaurantPatch.request.method).toBe('PATCH');
    restaurantPatch.flush({ data: { id: 'restaurant-2', name: 'Updated Restaurant' } });
    expect((await updateRestaurant).data.name).toBe('Updated Restaurant');

    const outletList = firstValueFrom(service.listOutlets({
      page: 1,
      pageSize: 20,
      sortBy: 'name',
      sortOrder: 'asc',
      restaurantId: 'restaurant-1',
    }));
    const outletGet = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/outlets` &&
      candidate.params.get('restaurantId') === 'restaurant-1');
    outletGet.flush({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } });
    expect((await outletList).data).toEqual([]);

    const createOutlet = firstValueFrom(service.createOutlet({
      restaurantId: 'restaurant-1',
      name: 'Persisted Outlet',
      code: 'OUT-PERSISTED',
      addressLine1: '1 Main Street',
      city: 'Pune',
      country: 'India',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
    }));
    const outletPost = http.expectOne(`${apiBaseUrl}/outlets`);
    expect(outletPost.request.method).toBe('POST');
    outletPost.flush({ data: { id: 'outlet-2', restaurantId: 'restaurant-1', name: 'Persisted Outlet' } });
    expect((await createOutlet).data.id).toBe('outlet-2');

    const outlet = firstValueFrom(service.getOutlet('outlet-2'));
    http.expectOne(`${apiBaseUrl}/outlets/outlet-2`).flush({ data: { id: 'outlet-2', restaurantId: 'restaurant-1' } });
    expect((await outlet).data.restaurantId).toBe('restaurant-1');

    const updateOutlet = firstValueFrom(service.updateOutlet('outlet-2', {
      name: 'Updated Outlet',
      code: 'OUT-PERSISTED',
      addressLine1: '2 Main Street',
      city: 'Pune',
      country: 'India',
      timezone: 'UTC',
      currency: 'INR',
    }));
    const outletPatch = http.expectOne(`${apiBaseUrl}/outlets/outlet-2`);
    expect(outletPatch.request.method).toBe('PATCH');
    outletPatch.flush({ data: { id: 'outlet-2', name: 'Updated Outlet' } });
    expect((await updateOutlet).data.name).toBe('Updated Outlet');
  });

  it('requests the entire authorized organization instead of the selected workspace', async () => {
    const result = firstValueFrom(service.listRestaurants({
      page: 1, pageSize: 20, sortBy: 'name', sortOrder: 'asc', organizationId: 'organization-1',
    }));
    const request = http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/restaurants`);
    expect(request.request.params.has('workspaceId')).toBeFalse();
    expect(request.request.context.get(ORGANIZATION_SCOPE_REQUEST)).toBeTrue();
    expect(request.request.headers.has('Authorization')).toBeTrue();
    expect(request.request.headers.get('X-Organization-Id')).toBe('organization-1');
    expect(request.request.headers.has('X-Workspace-Id')).toBeFalse();
    expect(request.request.headers.has('X-Restaurant-Id')).toBeFalse();
    expect(request.request.headers.has('X-Outlet-Id')).toBeFalse();
    request.flush({
      data: [{ id: 'restaurant-2', workspaceId: 'workspace-2' }],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    expect((await result).data[0].workspaceId).toBe('workspace-2');
  });

  it('rejects parent scopes that differ from the authorized selected context before making a request', () => {
    expect(() => service.listRestaurants({
      page: 1,
      pageSize: 20,
      sortBy: 'name',
      sortOrder: 'asc',
      organizationId: 'organization-2',
      workspaceId: 'workspace-1',
    })).toThrowError(/authenticated organization/);
    expect(() => service.createRestaurant({
      workspaceId: 'not-an-authorized-workspace',
      name: 'Invalid parent',
      code: 'INVALID',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
    })).toThrowError(/authorized parent workspace/);
    expect(() => service.listOutlets({
      page: 1,
      pageSize: 20,
      sortBy: 'name',
      sortOrder: 'asc',
      restaurantId: 'restaurant-2',
    })).toThrowError(/selected restaurant/);
    expect(() => service.createOutlet({
      restaurantId: 'restaurant-2',
      name: 'Invalid parent',
      code: 'OUT-INVALID',
      addressLine1: '1 Main Street',
      city: 'Pune',
      country: 'India',
      timezone: 'UTC',
      currency: 'INR',
    })).toThrowError(/selected restaurant/);
    http.expectNone(() => true);
  });

  for (const workspaceId of [null, 'workspace-1']) {
    it(`creates under a form-selected workspace with global workspace ${workspaceId ?? 'unselected'}`, async () => {
      context.update((current) => ({ ...current, workspaceId }));
      const result = firstValueFrom(service.createRestaurant({
        workspaceId: 'workspace-2', name: 'New Restaurant', code: 'NEW',
        timezone: 'UTC', currency: 'USD', locale: 'en-US',
      }));
      const request = http.expectOne(`${apiBaseUrl}/restaurants`);
      expect(request.request.body.workspaceId).toBe('workspace-2');
      expect(request.request.context.get(ORGANIZATION_SCOPE_REQUEST)).toBeTrue();
      request.flush({ data: { id: 'created', workspaceId: 'workspace-2' } });
      expect((await result).data.workspaceId).toBe('workspace-2');
      expect(context().workspaceId).toBe(workspaceId);
    });
  }

  it('rejects empty, inactive, unknown and cross-organization workspaces before HTTP submission', () => {
    for (const workspaceId of ['', 'inactive-workspace', 'foreign-workspace', 'unknown']) {
      expect(() => service.createRestaurant({
        workspaceId, name: 'Invalid', code: 'INVALID', timezone: 'UTC', currency: 'USD', locale: 'en-US',
      })).toThrowError(/authorized parent workspace/);
    }
    http.expectNone(() => true);
  });
});
