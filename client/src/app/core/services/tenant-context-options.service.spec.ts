import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TenantContextOptionsService } from './tenant-context-options.service';
import { TenantContextService } from './tenant-context.service';
import { API_BASE_URL } from '../tokens/api-base-url.token';

describe('TenantContextOptionsService', () => {
  let service: TenantContextOptionsService;
  let tenant: TenantContextService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'https://api.example.test/api/v1' },
      ],
    });
    service = TestBed.inject(TenantContextOptionsService);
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
  });

  afterEach(() => http.verify());

  it('validates the backend hierarchy, normalizes restaurant timeZone, and selects singleton paths', async () => {
    const response = firstValueFrom(service.loadAvailable(true));
    http.expectOne('https://api.example.test/api/v1/auth/context-options').flush({ data: options() });

    expect(await response).toBeTrue();
    expect(tenant.context()).toEqual({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    });
    expect(tenant.restaurants()[0].timeZone).toBe('UTC');
    expect(tenant.outlets().map((outlet) => outlet.id)).toEqual(['outlet-1']);
  });

  it('pins the authenticated context to the server-returned restaurant binding', async () => {
    const data = options() as Record<string, unknown>;
    data['restaurantBoundRestaurantId'] = 'restaurant-1';
    const response = firstValueFrom(service.loadAvailable(true));
    http.expectOne('https://api.example.test/api/v1/auth/context-options').flush({ data });

    expect(await response).toBeTrue();
    expect(tenant.isRestaurantBound()).toBeTrue();
    expect(tenant.context()).toEqual({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    });
    expect(() => tenant.selectRestaurant(null)).toThrowError(/cannot change restaurant/);
  });

  it('clears selected descendants and reports option load failures', async () => {
    const initial = firstValueFrom(service.loadAvailable());
    http.expectOne('https://api.example.test/api/v1/auth/context-options').flush({ data: options() });
    await initial;
    tenant.selectWorkspace('workspace-1');
    tenant.selectRestaurant('restaurant-1');
    tenant.selectOutlet('outlet-1');

    const response = firstValueFrom(service.loadAvailable());
    http.expectOne('https://api.example.test/api/v1/auth/context-options').flush(
      { error: { code: 'DATABASE_ERROR', message: 'Unavailable' } },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(await response).toBeFalse();
    expect(tenant.context().workspaceId).toBeNull();
    expect(tenant.context().restaurantId).toBeNull();
    expect(tenant.optionsError()).toBeTruthy();
    expect(tenant.optionsLoading()).toBeFalse();
  });

  it('identifies forbidden context-option access separately from service failures', async () => {
    const response = firstValueFrom(service.loadAvailable());
    http.expectOne('https://api.example.test/api/v1/auth/context-options').flush(
      { error: { code: 'FORBIDDEN', message: 'Forbidden' } },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(await response).toBeFalse();
    expect(service.authorizationDenied()).toBeTrue();
    expect(tenant.optionsError()).toBe("You don't have permission to perform this action.");
  });

  it('treats an empty authorized hierarchy as access denied, not a service failure', async () => {
    const response = firstValueFrom(service.loadAvailable());
    http.expectOne('https://api.example.test/api/v1/auth/context-options').flush({
      data: {
        restaurantBoundRestaurantId: null,
        organizations: [],
        workspaces: [],
        restaurants: [],
        outlets: [],
      },
    });

    expect(await response).toBeFalse();
    expect(service.authorizationDenied()).toBeTrue();
    expect(tenant.optionsError()).toBe("You don't have permission to perform this action.");
  });
});

function options(): unknown {
  const createdAt = '2026-01-01T00:00:00.000Z';
  return {
    restaurantBoundRestaurantId: null,
    organizations: [{
      id: 'organization-1', name: 'Org', code: 'ORG', status: 'ACTIVE', createdAt, updatedAt: createdAt,
    }],
    workspaces: [{
      id: 'workspace-1', organizationId: 'organization-1', name: 'Workspace',
      code: 'WS', status: 'ACTIVE', createdAt, updatedAt: createdAt,
    }],
    restaurants: [{
      id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant', code: 'REST',
      status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US',
      createdAt, updatedAt: createdAt,
    }],
    outlets: [{
      id: 'outlet-1', restaurantId: 'restaurant-1', name: 'Outlet', code: 'OUT',
      status: 'ACTIVE', timezone: 'UTC', currency: 'USD', createdAt, updatedAt: createdAt,
    }],
  };
}
