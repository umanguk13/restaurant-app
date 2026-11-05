import { ActivatedRouteSnapshot, Router, UrlTree, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { TenantContextService } from '../services/tenant-context.service';
import { CapabilityService } from '../auth/capability.service';
import { capabilityGuard } from './capability.guard';
import { API_BASE_URL } from '../tokens/api-base-url.token';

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
