import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, UrlTree, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom, Observable, of } from 'rxjs';
import { ApplicationContextService } from '../services/application-context.service';
import { CapabilityService } from '../auth/capability.service';
import { NavigationService } from '../services/navigation.service';
import { TenantContextService } from '../services/tenant-context.service';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import { applicationContextGuard } from './application-context.guard';

describe('applicationContextGuard', () => {
  it('waits for context initialization before checking route capability', async () => {
    const tenant = new TenantContextService();
    tenant.initializeFromUser({
      id: 'user-1',
      organizationId: 'organization-1',
      email: 'user@example.test',
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
    });
    const timestamp = new Date().toISOString();
    const options = {
      organizations: [{
        id: 'organization-1', name: 'Organization', code: 'ORG', status: 'ACTIVE' as const,
        createdAt: timestamp, updatedAt: timestamp,
      }],
      workspaces: [{
        id: 'workspace-1', organizationId: 'organization-1', name: 'Workspace',
        code: 'WS', status: 'ACTIVE' as const, createdAt: timestamp, updatedAt: timestamp,
      }],
      restaurants: [{
        id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant', code: 'REST',
        status: 'ACTIVE' as const, timeZone: 'UTC', currency: 'USD',
        createdAt: timestamp, updatedAt: timestamp,
      }],
      outlets: [],
    };
    const initialize = jasmine.createSpy('initialize').and.callFake(() => {
      tenant.setContextOptions(options);
      tenant.selectWorkspace('workspace-1');
      tenant.selectRestaurant('restaurant-1');
      return of(true);
    });
    const loadCapabilities = jasmine.createSpy('loadForScope').and.returnValue(of(true));
    const canForScope = jasmine.createSpy('canForScope').and.returnValue(true);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'https://api.example.test/api/v1' },
        { provide: ApplicationContextService, useValue: { initialize } },
        {
          provide: CapabilityService,
          useValue: {
            loadForScope: loadCapabilities,
            canForScope,
            hasErrorForScope: () => false,
            authorizationDeniedForScope: () => false,
          },
        },
        { provide: NavigationService, useValue: new NavigationService() },
        { provide: TenantContextService, useValue: tenant },
      ],
    });
    const route = {
      data: {},
      pathFromRoot: [{ routeConfig: { path: '' } }, { routeConfig: { path: 'dashboard' } }],
    } as unknown as ActivatedRouteSnapshot;
    const result = await firstValueFrom(TestBed.runInInjectionContext(() =>
      applicationContextGuard(route, TestBed.inject(Router).routerState.snapshot),
    ) as Observable<boolean | UrlTree>);

    expect(result).toBeTrue();
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(loadCapabilities).toHaveBeenCalledOnceWith('RESTAURANT', 'restaurant-1');
    expect(canForScope).toHaveBeenCalledWith({
      domain: 'reporting-reports',
      action: 'READ',
      scope: 'RESTAURANT',
    }, 'restaurant-1');
  });

  it('routes a forbidden context load to the established forbidden page', async () => {
    const initialize = jasmine.createSpy('initialize').and.returnValue(of(false));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'https://api.example.test/api/v1' },
        { provide: ApplicationContextService, useValue: { initialize, failureKind: () => 'authorization' } },
        {
          provide: CapabilityService,
          useValue: {
            loadForScope: () => of(false),
            canForScope: () => false,
            hasErrorForScope: () => false,
            authorizationDeniedForScope: () => false,
          },
        },
        { provide: NavigationService, useValue: new NavigationService() },
        { provide: TenantContextService, useValue: new TenantContextService() },
      ],
    });
    const router = TestBed.inject(Router);
    const route = {
      data: {},
      pathFromRoot: [{ routeConfig: { path: '' } }, { routeConfig: { path: 'inventory' } }],
    } as unknown as ActivatedRouteSnapshot;
    const result = await firstValueFrom(TestBed.runInInjectionContext(() =>
      applicationContextGuard(route, router.routerState.snapshot),
    ) as Observable<boolean | UrlTree>);

    expect(result instanceof UrlTree).toBeTrue();
    expect(router.serializeUrl(result as UrlTree)).toBe('/forbidden');
    expect(initialize).toHaveBeenCalledTimes(1);
  });
});
