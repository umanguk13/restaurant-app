import { ActivatedRouteSnapshot, Router, UrlTree, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { TenantContextService } from '../services/tenant-context.service';
import { CapabilityService } from '../auth/capability.service';
import { capabilityGuard } from './capability.guard';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import { routes } from '../../app.routes';

describe('capabilityGuard', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: API_BASE_URL, useValue: 'https://api.example.test/api/v1' },
    ],
  }));

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  function initializeRestaurantContext(): void {
    const tenant = TestBed.inject(TenantContextService);
    const timestamp = new Date().toISOString();
    tenant.initializeFromUser({
      id: 'user-1',
      organizationId: 'organization-1',
      email: 'user@example.test',
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
    });
    tenant.setContextOptions({
      organizations: [{
        id: 'organization-1', name: 'Organization', code: 'ORG', status: 'ACTIVE', createdAt: timestamp, updatedAt: timestamp,
      }],
      workspaces: [{
        id: 'workspace-1', organizationId: 'organization-1', name: 'Workspace',
        code: 'WS', status: 'ACTIVE', createdAt: timestamp, updatedAt: timestamp,
      }],
      restaurants: [{
        id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant',
        code: 'REST', status: 'ACTIVE', timeZone: 'UTC', currency: 'USD',
        createdAt: timestamp, updatedAt: timestamp,
      }],
      outlets: [],
    });
    tenant.selectWorkspace('workspace-1');
    tenant.setContextOptions({
      organizations: [{
        id: 'organization-1', name: 'Organization', code: 'ORG', status: 'ACTIVE', createdAt: timestamp, updatedAt: timestamp,
      }],
      workspaces: [{
        id: 'workspace-1', organizationId: 'organization-1', name: 'Workspace',
        code: 'WS', status: 'ACTIVE', createdAt: timestamp, updatedAt: timestamp,
      }],
      restaurants: [{
        id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant',
        code: 'REST', status: 'ACTIVE', timeZone: 'UTC', currency: 'USD',
        createdAt: timestamp, updatedAt: timestamp,
      }],
      outlets: [],
    });
    tenant.selectRestaurant('restaurant-1');
  }

  it('allows only a capability supplied by the backend and otherwise fails closed', async () => {
    const state = TestBed.inject(Router).routerState.snapshot;
    const http = TestBed.inject(HttpTestingController);
    initializeRestaurantContext();

    const allowedRequest = firstValueFrom(TestBed.runInInjectionContext(() => capabilityGuard({
      data: { capability: { domain: 'orders', action: 'read', scope: 'RESTAURANT' } },
    } as unknown as ActivatedRouteSnapshot, state)) as Observable<boolean | UrlTree>);
    http.expectOne((candidate) => candidate.url.endsWith('/auth/capabilities'))
      .flush({ data: { scopeType: 'RESTAURANT', scopeId: 'restaurant-1', capabilities: [{ domain: 'orders', action: 'READ', scope: 'ORGANIZATION' }] } });
    const allowed = await allowedRequest;
    const denied = await firstValueFrom(TestBed.runInInjectionContext(() => capabilityGuard({
      data: { capability: { domain: 'payments', action: 'READ', scope: 'RESTAURANT' } },
    } as unknown as ActivatedRouteSnapshot, state)) as Observable<boolean | UrlTree>);
    const malformed = await firstValueFrom(TestBed.runInInjectionContext(() => capabilityGuard({
      data: { capability: { domain: 'orders', action: 'READ', scope: 'INVALID' } },
    } as unknown as ActivatedRouteSnapshot, state)) as Observable<boolean | UrlTree>);

    expect(allowed).toBeTrue();
    expect((denied as UrlTree).toString()).toContain('/forbidden');
    expect(malformed.toString()).toContain('/forbidden');
  });

  it('sends users to context selection, not access denied, when the required context level is not selected', async () => {
    const state = TestBed.inject(Router).routerState.snapshot;
    TestBed.inject(TenantContextService).initializeFromUser({
      id: 'user-1', organizationId: 'organization-1', email: 'user@example.test',
      firstName: 'Test', lastName: 'User', status: 'ACTIVE',
    });
    const result = await firstValueFrom(TestBed.runInInjectionContext(() => capabilityGuard({
      data: { capability: { domain: 'reporting-reports', action: 'READ', scope: 'RESTAURANT' } },
    } as unknown as ActivatedRouteSnapshot, state)) as Observable<boolean | UrlTree>);

    expect((result as UrlTree).toString()).toBe('/context');
  });

  function evaluateRestaurantRoute(path: string): Observable<boolean | UrlTree> {
    TestBed.inject(TenantContextService).initializeFromUser({
      id: 'admin-1', organizationId: 'organization-1', email: 'admin@example.test',
      firstName: 'Test', lastName: 'Admin', status: 'ACTIVE',
    });
    const route = routes.find((candidate) => candidate.path === '')?.children
      ?.find((candidate) => candidate.path === path);
    if (!route) throw new Error(`Missing restaurant route: ${path}`);
    return TestBed.runInInjectionContext(() => capabilityGuard({
      data: route.data ?? {},
      pathFromRoot: [{ routeConfig: { path: '' } }, { routeConfig: route }],
    } as unknown as ActivatedRouteSnapshot, TestBed.inject(Router).routerState.snapshot)) as Observable<boolean | UrlTree>;
  }

  it('allows the restaurant directory without a selected location after checking the organization grant', () => {
    let result: boolean | UrlTree | undefined;
    evaluateRestaurantRoute('restaurant').subscribe((value) => result = value);

    expect(result).toBeUndefined();
    const request = TestBed.inject(HttpTestingController).expectOne((candidate) =>
      candidate.url.endsWith('/auth/capabilities') &&
      candidate.params.get('scopeType') === 'ORGANIZATION' &&
      candidate.params.get('scopeId') === 'organization-1',
    );
    request.flush({ data: {
      scopeType: 'ORGANIZATION', scopeId: 'organization-1',
      capabilities: [{ domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION' }],
    } });

    expect(result).toBeTrue();
    expect(TestBed.inject(TenantContextService).context()).toEqual({
      organizationId: 'organization-1', workspaceId: null, restaurantId: null, outletId: null,
    });
  });

  it('denies the restaurant directory when the organization restaurant grant is absent', () => {
    let result: boolean | UrlTree | undefined;
    evaluateRestaurantRoute('restaurant').subscribe((value) => result = value);
    TestBed.inject(HttpTestingController).expectOne((candidate) =>
      candidate.url.endsWith('/auth/capabilities'),
    ).flush({ data: { scopeType: 'ORGANIZATION', scopeId: 'organization-1', capabilities: [] } });

    expect(result?.toString()).toBe('/forbidden');
  });

  it('surfaces a directory capability-load failure instead of granting access', () => {
    let result: boolean | UrlTree | undefined;
    evaluateRestaurantRoute('restaurant').subscribe((value) => result = value);
    TestBed.inject(HttpTestingController).expectOne((candidate) =>
      candidate.url.endsWith('/auth/capabilities'),
    ).flush({ error: { code: 'UNAVAILABLE', message: 'Unavailable.' } }, {
      status: 503, statusText: 'Service Unavailable',
    });

    expect(result?.toString()).toBe('/context-error');
  });

  it('opens the creation form without selecting a global workspace while retaining organization authorization', async () => {
    const result = firstValueFrom(evaluateRestaurantRoute('restaurant/new'));
    TestBed.inject(HttpTestingController).expectOne((candidate) =>
      candidate.url.endsWith('/auth/capabilities'),
    ).flush({ data: {
      scopeType: 'ORGANIZATION', scopeId: 'organization-1',
      capabilities: [{ domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION' }],
    } });
    expect(await result).toBeTrue();
    expect(TestBed.inject(TenantContextService).workspaceId()).toBeNull();
  });

  it('still denies direct access to restaurant creation without organization restaurant read access', async () => {
    const result = firstValueFrom(evaluateRestaurantRoute('restaurant/new'));
    TestBed.inject(HttpTestingController).expectOne((candidate) =>
      candidate.url.endsWith('/auth/capabilities'),
    ).flush({ data: { scopeType: 'ORGANIZATION', scopeId: 'organization-1', capabilities: [] } });
    expect((await result).toString()).toBe('/forbidden');
  });

  it('waits for backend capabilities before allowing navigation', () => {
    initializeRestaurantContext();
    const http = TestBed.inject(HttpTestingController);
    const state = TestBed.inject(Router).routerState.snapshot;
    const result$ = TestBed.runInInjectionContext(() => capabilityGuard({
      data: { capability: { domain: 'orders', action: 'READ', scope: 'RESTAURANT' } },
    } as unknown as ActivatedRouteSnapshot, state)) as Observable<boolean | UrlTree>;
    let result: boolean | UrlTree | undefined;
    result$.subscribe((value) => result = value);

    expect(result).toBeUndefined();
    http.expectOne((candidate) =>
      candidate.url === 'https://api.example.test/api/v1/auth/capabilities' &&
      candidate.params.get('scopeType') === 'RESTAURANT',
    ).flush({ data: { scopeType: 'RESTAURANT', scopeId: 'restaurant-1', capabilities: [{ domain: 'orders', action: 'READ', scope: 'RESTAURANT' }] } });

    expect(result).toBeTrue();
  });
});
