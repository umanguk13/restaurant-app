import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { computed } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import { CapabilityService } from './capability.service';
import { TenantContextService } from '../services/tenant-context.service';

describe('CapabilityService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: CapabilityService;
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
    service = TestBed.inject(CapabilityService);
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

  it('loads only backend capabilities for the current authenticated scope', async () => {
    const loaded = firstValueFrom(service.loadForCurrentContext());
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'ORGANIZATION' &&
      candidate.params.get('scopeId') === 'organization-1',
    );
    request.flush({ data: { scopeType: 'ORGANIZATION', scopeId: 'organization-1', capabilities: [{ domain: 'orders', action: 'READ', scope: 'RESTAURANT' }] } });

    expect(await loaded).toBeTrue();
    expect(service.can({ domain: 'orders', action: 'read', scope: 'RESTAURANT' })).toBeTrue();
    expect(service.hasCapability({ domain: 'orders', action: 'READ', scope: 'RESTAURANT' })).toBeTrue();
    expect(service.hasAnyCapability([
      { domain: 'orders', action: 'CREATE', scope: 'RESTAURANT' },
      { domain: 'orders', action: 'READ', scope: 'RESTAURANT' },
    ])).toBeTrue();
    expect(service.hasAllCapabilities([
      { domain: 'orders', action: 'READ', scope: 'RESTAURANT' },
      { domain: 'orders', action: 'CREATE', scope: 'RESTAURANT' },
    ])).toBeFalse();
    expect(service.hasAnyCapability([])).toBeFalse();
    expect(service.hasAllCapabilities([])).toBeFalse();
  });

  it('evaluates delegable permission scopes at the explicit organization resource, not a selected descendant', () => {
    const permission = { domain: 'orders', action: 'READ', scope: 'RESTAURANT' as const };
    expect(service.canAtScope(permission, 'ORGANIZATION', 'organization-1')).toBeFalse();
    service.loadForScope('ORGANIZATION', 'organization-1').subscribe();
    http.expectOne((request) => request.url === `${apiBaseUrl}/auth/capabilities`).flush({
      data: { scopeType: 'ORGANIZATION', scopeId: 'organization-1', capabilities: [permission] },
    });
    expect(service.canAtScope(permission, 'ORGANIZATION', 'organization-1')).toBeTrue();
    expect(service.canAtScope(permission, 'ORGANIZATION', 'another-organization')).toBeFalse();
    expect(service.canAtScope({ ...permission, action: 'CREATE' }, 'ORGANIZATION', 'organization-1')).toBeFalse();
    expect(service.canForScope(permission, 'restaurant-1')).toBeFalse();
    service.clear();
    expect(service.canAtScope(permission, 'ORGANIZATION', 'organization-1')).toBeFalse();
  });

  it('keeps restaurant and outlet capability responses isolated while an outlet is selected', async () => {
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

    const outletLoad = firstValueFrom(service.loadForCurrentContext());
    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'OUTLET' &&
      candidate.params.get('scopeId') === 'outlet-1',
    ).flush({
      data: {
        scopeType: 'OUTLET',
        scopeId: 'outlet-1',
        capabilities: [{ domain: 'pos', action: 'CREATE', scope: 'OUTLET' }],
      },
    });
    expect(await outletLoad).toBeTrue();

    const restaurantLoad = firstValueFrom(service.loadForScope('RESTAURANT', 'restaurant-1'));
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'RESTAURANT' &&
      candidate.params.get('scopeId') === 'restaurant-1');
    request.flush({
      data: {
        scopeType: 'RESTAURANT',
        scopeId: 'restaurant-1',
        capabilities: [{ domain: 'customers', action: 'READ', scope: 'RESTAURANT' }],
      },
    });

    expect(await restaurantLoad).toBeTrue();
    expect(service.capabilities()).toEqual([
      { domain: 'pos', action: 'CREATE', scope: 'OUTLET' },
    ]);
    expect(service.canForScope({ domain: 'customers', action: 'READ', scope: 'RESTAURANT' }, 'restaurant-1')).toBeTrue();
    expect(service.can({ domain: 'customers', action: 'READ', scope: 'RESTAURANT' })).toBeFalse();
    expect(service.canForScope({ domain: 'pos', action: 'CREATE', scope: 'OUTLET' }, 'outlet-1')).toBeTrue();
    expect(service.canForScope({ domain: 'pos', action: 'CREATE', scope: 'RESTAURANT' }, 'restaurant-1')).toBeFalse();

    const revoked = firstValueFrom(service.refreshForScope('RESTAURANT', 'restaurant-1'));
    expect(service.canForScope({ domain: 'customers', action: 'READ', scope: 'RESTAURANT' }, 'restaurant-1')).toBeFalse();
    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'RESTAURANT' &&
      candidate.params.get('scopeId') === 'restaurant-1',
    ).flush({
      data: { scopeType: 'RESTAURANT', scopeId: 'restaurant-1', capabilities: [] },
    });
    expect(await revoked).toBeTrue();
    expect(service.canForScope({ domain: 'customers', action: 'READ', scope: 'RESTAURANT' }, 'restaurant-1')).toBeFalse();

    const restored = firstValueFrom(service.refreshForScope('RESTAURANT', 'restaurant-1'));
    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'RESTAURANT' &&
      candidate.params.get('scopeId') === 'restaurant-1',
    ).flush({
      data: {
        scopeType: 'RESTAURANT',
        scopeId: 'restaurant-1',
        capabilities: [{ domain: 'customers', action: 'READ', scope: 'RESTAURANT' }],
      },
    });
    expect(await restored).toBeTrue();
    expect(service.canForScope({ domain: 'customers', action: 'READ', scope: 'RESTAURANT' }, 'restaurant-1')).toBeTrue();
  });

  it('discards an outlet capability response after switching to another authorized outlet', async () => {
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
    tenant.setOutlets(['outlet-1', 'outlet-2'].map((id) => ({
      id,
      restaurantId: 'restaurant-1',
      name: id,
      code: id,
      status: 'ACTIVE',
      timezone: 'UTC',
      createdAt: '',
      updatedAt: '',
    })));
    tenant.selectOutlet('outlet-1');

    const staleLoad = firstValueFrom(service.loadForCurrentContext());
    tenant.selectOutlet('outlet-2');
    const currentLoad = firstValueFrom(service.loadForCurrentContext());

    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'OUTLET' &&
      candidate.params.get('scopeId') === 'outlet-1',
    ).flush({
      data: {
        scopeType: 'OUTLET',
        scopeId: 'outlet-1',
        capabilities: [{ domain: 'orders', action: 'READ', scope: 'OUTLET' }],
      },
    });
    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'OUTLET' &&
      candidate.params.get('scopeId') === 'outlet-2',
    ).flush({
      data: {
        scopeType: 'OUTLET',
        scopeId: 'outlet-2',
        capabilities: [{ domain: 'orders', action: 'READ', scope: 'OUTLET' }],
      },
    });

    expect(await staleLoad).toBeFalse();
    expect(await currentLoad).toBeTrue();
    expect(service.canForScope({ domain: 'orders', action: 'READ', scope: 'OUTLET' }, 'outlet-1')).toBeFalse();
    expect(service.canForScope({ domain: 'orders', action: 'READ', scope: 'OUTLET' }, 'outlet-2')).toBeTrue();
  });

  it('fails closed on capability-source errors', async () => {
    const loaded = firstValueFrom(service.loadForCurrentContext());
    http.expectOne(`${apiBaseUrl}/auth/capabilities?scopeType=ORGANIZATION&scopeId=organization-1`)
      .flush({ error: { code: 'FORBIDDEN' } }, { status: 403, statusText: 'Forbidden' });
    expect(await loaded).toBeFalse();
    expect(service.hasError()).toBeTrue();
    expect(service.authorizationDenied()).toBeTrue();
    expect(service.can({ domain: 'orders', action: 'READ', scope: 'RESTAURANT' })).toBeFalse();
  });

  it('fails closed when the response does not confirm the requested context', async () => {
    const loaded = firstValueFrom(service.loadForCurrentContext());
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/auth/capabilities`)
      .flush({
        data: {
          scopeType: 'WORKSPACE',
          scopeId: 'different-workspace',
          capabilities: [{ domain: 'orders', action: 'READ', scope: 'RESTAURANT' }],
        },
      });

    expect(await loaded).toBeFalse();
    expect(service.hasError()).toBeTrue();
    expect(service.capabilities()).toEqual([]);
  });

  it('revokes cached grants when an explicit refresh returns an updated capability set', async () => {
    const initialLoad = firstValueFrom(service.loadForCurrentContext());
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/auth/capabilities`)
      .flush({
        data: {
          scopeType: 'ORGANIZATION',
          scopeId: 'organization-1',
          capabilities: [{ domain: 'inventory-stock', action: 'ADJUST', scope: 'OUTLET' }],
        },
      });
    expect(await initialLoad).toBeTrue();
    expect(service.can({ domain: 'inventory-stock', action: 'ADJUST', scope: 'OUTLET' })).toBeTrue();

    const refreshed = firstValueFrom(service.refresh());
    expect(service.can({ domain: 'inventory-stock', action: 'ADJUST', scope: 'OUTLET' })).toBeFalse();
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/auth/capabilities`)
      .flush({
        data: {
          scopeType: 'ORGANIZATION',
          scopeId: 'organization-1',
          capabilities: [],
        },
      });

    expect(await refreshed).toBeTrue();
    expect(service.can({ domain: 'inventory-stock', action: 'ADJUST', scope: 'OUTLET' })).toBeFalse();
  });

  it('refreshes expired grants before making another authorization decision', async () => {
    let now = 1_000;
    spyOn(Date, 'now').and.callFake(() => now);
    const loaded = firstValueFrom(service.loadForCurrentContext());
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/auth/capabilities`)
      .flush({
        data: {
          scopeType: 'ORGANIZATION',
          scopeId: 'organization-1',
          capabilities: [{ domain: 'inventory-recipes', action: 'READ', scope: 'OUTLET' }],
        },
      });
    expect(await loaded).toBeTrue();
    expect(service.can({ domain: 'inventory-recipes', action: 'READ', scope: 'OUTLET' })).toBeTrue();

    now += 30_001;
    expect(service.can({ domain: 'inventory-recipes', action: 'READ', scope: 'OUTLET' })).toBeFalse();
    await Promise.resolve();
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/auth/capabilities`)
      .flush({
        data: {
          scopeType: 'ORGANIZATION',
          scopeId: 'organization-1',
          capabilities: [{ domain: 'inventory-recipes', action: 'READ', scope: 'OUTLET' }],
        },
      });

    expect(service.can({ domain: 'inventory-recipes', action: 'READ', scope: 'OUTLET' })).toBeTrue();
  });

  it('invalidates grants when the selected context changes', async () => {
    const loaded = firstValueFrom(service.loadForCurrentContext());
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/auth/capabilities`)
      .flush({ data: { scopeType: 'ORGANIZATION', scopeId: 'organization-1', capabilities: [{ domain: 'orders', action: 'READ', scope: 'RESTAURANT' }] } });
    expect(await loaded).toBeTrue();
    expect(service.can({ domain: 'orders', action: 'READ', scope: 'RESTAURANT' })).toBeTrue();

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

    expect(service.can({ domain: 'orders', action: 'READ', scope: 'RESTAURANT' })).toBeFalse();
    const nextLoad = firstValueFrom(service.loadForCurrentContext());
    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'WORKSPACE' &&
      candidate.params.get('scopeId') === 'workspace-1',
    ).flush({ data: { scopeType: 'WORKSPACE', scopeId: 'workspace-1', capabilities: [] } });
    expect(await nextLoad).toBeTrue();
  });

  it('reactively exposes grants loaded after selecting an outlet context', async () => {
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

    const hasOrders = computed(() =>
      service.can({ domain: 'orders', action: 'READ', scope: 'RESTAURANT' }),
    );
    expect(hasOrders()).toBeFalse();

    const loaded = firstValueFrom(service.loadForCurrentContext());
    http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/auth/capabilities` &&
      candidate.params.get('scopeType') === 'OUTLET' &&
      candidate.params.get('scopeId') === 'outlet-1',
    ).flush({
      data: {
        scopeType: 'OUTLET',
        scopeId: 'outlet-1',
        capabilities: [{ domain: 'orders', action: 'READ', scope: 'RESTAURANT' }],
      },
    });

    expect(await loaded).toBeTrue();
    expect(hasOrders()).toBeTrue();
  });
});
