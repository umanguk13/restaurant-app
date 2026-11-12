import { TestBed } from '@angular/core/testing';
import { signal, WritableSignal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { Capability } from '../../core/auth/auth.models';
import { CapabilityService } from '../../core/auth/capability.service';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { ShellComponent } from './shell.component';

describe('ShellComponent', () => {
  const scopeRank = { ORGANIZATION: 0, WORKSPACE: 1, RESTAURANT: 2, OUTLET: 3 } as const;

  it('loads and evaluates navigation permissions at their declared scopes across outlet changes', async () => {
    const tenant = new TenantContextService();
    tenant.initializeFromUser({
      id: 'user-1',
      organizationId: 'organization-1',
      email: 'user@example.test',
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
    });
    tenant.setOrganizations([{
      id: 'organization-1',
      name: 'Organization',
      code: 'ORG',
      status: 'ACTIVE',
      createdAt: '',
      updatedAt: '',
    }]);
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
    tenant.setOutlets([
      {
        id: 'outlet-1',
        restaurantId: 'restaurant-1',
        name: 'Outlet 1',
        code: 'outlet-1',
        status: 'ACTIVE',
        timezone: 'UTC',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'outlet-2',
        restaurantId: 'restaurant-1',
        name: 'Outlet 2',
        code: 'outlet-2',
        status: 'ACTIVE',
        timezone: 'UTC',
        createdAt: '',
        updatedAt: '',
      },
    ]);

    const applicationState = signal<'idle' | 'loading' | 'ready' | 'error'>('ready');
    const grants: WritableSignal<Map<string, Capability[]>> = signal(new Map([
      ['RESTAURANT:restaurant-1', [{ domain: 'customers', action: 'READ', scope: 'RESTAURANT' }]],
    ]));
    const loadedScopes = new Set<string>();
    const requestedScopes: string[] = [];
    const capabilityService = {
      capabilities: signal<readonly Capability[]>([]),
      loadForScope: (scope: Capability['scope'], scopeId: string) => {
        requestedScopes.push(`${scope}:${scopeId}`);
        loadedScopes.add(`${scope}:${scopeId}`);
        return of(true);
      },
      canForScope: (required: Capability, scopeId: string) =>
        (grants().get(`${required.scope}:${scopeId}`) ?? []).some((granted) =>
          granted.domain === required.domain &&
          granted.action.toUpperCase() === required.action.toUpperCase() &&
          scopeRank[granted.scope] <= scopeRank[required.scope],
        ),
      isScopeLoaded: (scope: Capability['scope'], scopeId: string) =>
        loadedScopes.has(`${scope}:${scopeId}`),
      hasErrorForScope: () => false,
      authorizationDeniedForScope: () => false,
    };
    const auth = {
      user: signal({
        id: 'user-1',
        organizationId: 'organization-1',
        email: 'user@example.test',
        firstName: 'Test',
        lastName: 'User',
        status: 'ACTIVE',
      }),
      logout: () => of(void 0),
      sessionChanges$: new Subject<'authenticated' | 'loggedOut'>(),
    };
    const applicationContext = {
      state: applicationState,
      error: signal<string | null>(null),
      initialize: () => of(true),
      selectOutlet: (outletId: string | null) => {
        applicationState.set('loading');
        tenant.selectOutlet(outletId);
        applicationState.set('ready');
        return of(true);
      },
      selectWorkspace: () => of(true),
      selectRestaurant: () => of(true),
    };

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: CapabilityService, useValue: capabilityService },
        { provide: TenantContextService, useValue: tenant },
        { provide: ApplicationContextService, useValue: applicationContext },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const breadcrumbLabels = () => Array.from(
      fixture.nativeElement.querySelectorAll('.breadcrumbs li') as NodeListOf<HTMLElement>,
      (item) => item.textContent?.trim(),
    );

    expect(requestedScopes).toContain('RESTAURANT:restaurant-1');
    expect(requestedScopes).not.toContain('OUTLET:outlet-1');
    expect(fixture.nativeElement.querySelector('a[href="/customers"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('No features are authorized for this context.');
    expect(fixture.nativeElement.querySelector('.breadcrumbs').textContent).toContain('Organization');
    expect(fixture.nativeElement.querySelector('.breadcrumbs').textContent).toContain('Restaurant');
    expect(fixture.nativeElement.querySelector('.breadcrumbs').textContent).not.toContain('organization-1');

    fixture.componentInstance.routeUrl.set('/restaurant');
    fixture.detectChanges();
    expect(breadcrumbLabels()).toEqual(['DineMitra', 'Restaurants']);
    expect(fixture.nativeElement.querySelector('.organization-context')?.textContent.trim()).toBe('DineMitra');
    expect(fixture.nativeElement.querySelector('.context-label')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Organization-wide restaurant directory');
    expect(fixture.nativeElement.querySelectorAll('.context-controls select').length).toBe(3);

    const firstOutletEvent = { target: { value: 'outlet-1' } } as unknown as Event;
    fixture.componentInstance.changeOutlet(firstOutletEvent);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(requestedScopes).toContain('OUTLET:outlet-1');

    grants.set(new Map([
      ['OUTLET:outlet-1', [{ domain: 'customers', action: 'READ', scope: 'OUTLET' }]],
    ]));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/customers"]')).toBeNull();

    const event = { target: { value: 'outlet-2' } } as unknown as Event;
    fixture.componentInstance.changeOutlet(event);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(requestedScopes).toContain('OUTLET:outlet-2');
    expect(fixture.nativeElement.querySelector('a[href="/customers"]')).toBeNull();

    const authorizedOptions = {
      organizations: tenant.organizations(),
      workspaces: tenant.workspaces(),
      restaurants: tenant.authorizedRestaurants(),
      outlets: tenant.authorizedOutlets(),
    };
    tenant.setContextOptions({
      ...authorizedOptions,
      restaurantBoundRestaurantId: 'restaurant-1',
    });
    tenant.selectOutlet('outlet-2');
    fixture.componentInstance.routeUrl.set('/dashboard');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.organization-context')).toBeNull();
    expect(fixture.nativeElement.querySelector('.restaurant-bound-context')?.textContent).toContain('Assigned restaurant: Restaurant');
    expect(fixture.nativeElement.querySelectorAll('.context-controls select').length).toBe(1);
    expect(fixture.nativeElement.querySelector('.context-reset')).toBeNull();
    expect(breadcrumbLabels()).toEqual(['Restaurant', 'Outlet 2', 'Dashboard']);

    tenant.selectOutlet('outlet-1');
    tenant.setContextOptions({
      ...authorizedOptions,
      outlets: [authorizedOptions.outlets[0]],
      restaurantBoundRestaurantId: 'restaurant-1',
    });
    fixture.componentInstance.routeUrl.set('/dashboard');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.context-controls select').length).toBe(0);
    expect(fixture.nativeElement.querySelector('.outlet-context')?.textContent).toContain('Outlet: Outlet 1');
    expect(breadcrumbLabels()).toEqual(['Restaurant', 'Outlet 1', 'Dashboard']);

    tenant.setContextOptions({
      ...authorizedOptions,
      restaurantBoundRestaurantId: null,
    });

    loadedScopes.add('ORGANIZATION:organization-1');
    grants.set(new Map([
      ['ORGANIZATION:organization-1', [{ domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION' }]],
    ]));
    fixture.detectChanges();
    expect(fixture.componentInstance.isPlatformAdmin()).toBeTrue();
    fixture.componentInstance.routeUrl.set('/restaurant');
    fixture.detectChanges();
    expect(breadcrumbLabels()).toEqual(['DineMitra', 'Restaurants']);
    expect(fixture.nativeElement.querySelector('.organization-context')?.textContent.trim()).toBe('DineMitra');
    expect(fixture.nativeElement.querySelector('.context-label')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.context-controls select').length).toBe(0);

    fixture.componentInstance.profileOpen = true;
    fixture.detectChanges();
    const profileDropdown = fixture.nativeElement.querySelector('.profile-dropdown') as HTMLElement;
    expect(profileDropdown.textContent).toContain('Test User');
    expect(profileDropdown.textContent).not.toContain('user@example.test');
  });
});
