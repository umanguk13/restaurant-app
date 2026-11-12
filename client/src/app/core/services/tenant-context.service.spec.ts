import { TestBed } from '@angular/core/testing';
import { AuthUser } from '../auth/auth.models';
import { TenantContextService } from './tenant-context.service';

describe('TenantContextService', () => {
  let service: TenantContextService;
  const user: AuthUser = {
    id: 'user-1',
    organizationId: 'organization-1',
    email: 'user@example.test',
    firstName: 'Test',
    lastName: 'User',
    status: 'ACTIVE',
  };

  beforeEach(() => {
    sessionStorage.removeItem('restaurant-os-authorized-context-v1');
    TestBed.configureTestingModule({});
    service = TestBed.inject(TenantContextService);
  });

  afterEach(() => sessionStorage.removeItem('restaurant-os-authorized-context-v1'));

  it('initializes only the authenticated organization and requires selected entities to come from backend options', () => {
    service.initializeFromUser(user);
    expect(service.context()).toEqual({
      organizationId: 'organization-1',
      workspaceId: null,
      restaurantId: null,
      outletId: null,
    });
    expect(() => service.selectWorkspace('arbitrary-workspace')).toThrowError(/backend-provided/);
  });

  it('clears child context when a parent scope changes and emits the updated context', () => {
    service.initializeFromUser(user);
    service.setWorkspaces([{
      id: 'workspace-1',
      organizationId: user.organizationId,
      name: 'Workspace',
      code: 'workspace',
      status: 'ACTIVE',
      createdAt: '',
      updatedAt: '',
    }]);
    service.selectWorkspace('workspace-1');
    const changed = jasmine.createSpy('contextChanged');
    service.contextChanged$.subscribe(changed);

    service.selectWorkspace(null);

    expect(service.context().workspaceId).toBeNull();
    expect(service.context().restaurantId).toBeNull();
    expect(service.context().outletId).toBeNull();
    expect(service.version()).toBe(3);
    expect(changed).toHaveBeenCalledWith(service.context());
  });

  it('restores a saved hierarchy only after backend options validate every level and clears it on logout', () => {
    service.initializeFromUser(user);
    service.setContextOptions(contextOptions());
    service.selectWorkspace('workspace-1');
    service.selectRestaurant('restaurant-1');
    service.setOutlets([outlet('outlet-1')]);
    service.selectOutlet('outlet-1');

    const restored = new TenantContextService();
    restored.initializeFromUser(user);

    expect(restored.context().restaurantId).toBeNull();
    restored.setContextOptions(contextOptions());
    expect(restored.context()).toEqual({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    });

    restored.clear();
    expect(sessionStorage.getItem('restaurant-os-authorized-context-v1')).toBeNull();
  });

  it('drops a saved outlet that no longer belongs to the authorized restaurant options', () => {
    sessionStorage.setItem('restaurant-os-authorized-context-v1', JSON.stringify({
      version: 1,
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-previous',
    }));
    service.initializeFromUser(user);
    service.setContextOptions(contextOptions());

    expect(service.context().workspaceId).toBe('workspace-1');
    expect(service.context().restaurantId).toBe('restaurant-1');
    expect(service.context().outletId).toBeNull();
    expect(service.restorationNotice()).toContain('no longer available');
  });

  it('pins a restaurant-bound user to the server-assigned restaurant while allowing authorized outlet changes', () => {
    service.initializeFromUser(user);
    service.setContextOptions({
      ...contextOptions(),
      restaurantBoundRestaurantId: 'restaurant-1',
    });

    expect(service.context()).toEqual({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
    });
    expect(service.isRestaurantBound()).toBeTrue();
    expect(() => service.selectWorkspace(null)).toThrowError(/cannot change workspace/);
    expect(() => service.selectRestaurant(null)).toThrowError(/cannot change restaurant/);

    service.selectOutlet('outlet-1');
    expect(service.context().outletId).toBe('outlet-1');
  });
});

function contextOptions() {
  const timestamp = '2026-01-01T00:00:00.000Z';
  return {
    organizations: [{
      id: 'organization-1', name: 'Organization', code: 'ORG', status: 'ACTIVE' as const,
      createdAt: timestamp, updatedAt: timestamp,
    }],
    workspaces: [{
      id: 'workspace-1', organizationId: 'organization-1', name: 'Workspace', code: 'WS',
      status: 'ACTIVE' as const, createdAt: timestamp, updatedAt: timestamp,
    }],
    restaurants: [{
      id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant', code: 'REST',
      status: 'ACTIVE' as const, currency: 'USD', timeZone: 'UTC',
      createdAt: timestamp, updatedAt: timestamp,
    }],
    outlets: [outlet('outlet-1')],
  };
}

function outlet(id: string) {
  return {
    id,
    restaurantId: 'restaurant-1',
    name: 'Outlet',
    code: id,
    status: 'ACTIVE' as const,
    timezone: 'UTC',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}
