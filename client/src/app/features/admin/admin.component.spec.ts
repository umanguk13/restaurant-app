import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, Event as RouterEvent } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextOptionsService } from '../../core/services/tenant-context-options.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService } from '../access/access-api.service';
import { RestaurantOutletAdminApiService } from './restaurant-outlet-admin-api.service';
import { AdminComponent } from './admin.component';

describe('AdminComponent', () => {
  let fixture: ComponentFixture<AdminComponent>;
  let component: AdminComponent;
  let api: jasmine.SpyObj<RestaurantOutletAdminApiService>;
  let accessApi: jasmine.SpyObj<AccessApiService>;
  let capabilities: jasmine.SpyObj<CapabilityService>;
  let routerEvents: Subject<RouterEvent>;
  let router: {
    url: string;
    events: Subject<RouterEvent>;
    navigate: jasmine.Spy;
    navigateByUrl: jasmine.Spy;
    createUrlTree: jasmine.Spy;
    serializeUrl: jasmine.Spy;
  };
  let tenant: {
    context: jasmine.Spy;
    organization: jasmine.Spy;
    workspaces: jasmine.Spy;
    restaurants: jasmine.Spy;
    workspaceId: jasmine.Spy;
    restaurantId: jasmine.Spy;
    optionsError: jasmine.Spy;
    contextChanged$: Subject<void>;
  };

  beforeEach(() => {
    routerEvents = new Subject<RouterEvent>();
    router = {
      url: '/restaurant',
      events: routerEvents,
      navigate: jasmine.createSpy('navigate'),
      navigateByUrl: jasmine.createSpy('navigateByUrl'),
      createUrlTree: jasmine.createSpy('createUrlTree').and.returnValue({}),
      serializeUrl: jasmine.createSpy('serializeUrl').and.returnValue(''),
    };
    api = jasmine.createSpyObj<RestaurantOutletAdminApiService>(
      'RestaurantOutletAdminApiService',
      ['listRestaurants', 'getRestaurant', 'createRestaurant', 'updateRestaurant', 'listOutlets', 'listOutletsForRestaurant', 'getOutlet', 'createOutlet', 'updateOutlet'],
    );
    api.listRestaurants.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    }));
    api.listOutletsForRestaurant.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 },
    }));
    accessApi = jasmine.createSpyObj<AccessApiService>('AccessApiService', ['listUsers']);
    accessApi.listUsers.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 },
    }));
    capabilities = jasmine.createSpyObj<CapabilityService>('CapabilityService', ['can', 'canForScope', 'canAtScope', 'loadForScope', 'loadForCurrentContext']);
    capabilities.can.and.returnValue(true);
    capabilities.canForScope.and.returnValue(true);
    capabilities.canAtScope.and.returnValue(true);
    capabilities.loadForScope.and.returnValue(of(true));
    capabilities.loadForCurrentContext.and.returnValue(of(true));
    tenant = {
      context: jasmine.createSpy('context').and.returnValue({
        organizationId: 'organization-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1', outletId: null,
      }),
      organization: jasmine.createSpy('organization').and.returnValue({ id: 'organization-1', name: 'Authorized Organization' }),
      workspaces: jasmine.createSpy('workspaces').and.returnValue([{ id: 'workspace-1', name: 'Authorized Workspace', organizationId: 'organization-1', status: 'ACTIVE' }]),
      restaurants: jasmine.createSpy('restaurants').and.returnValue([{ id: 'restaurant-1', name: 'Authorized Restaurant' }]),
      workspaceId: jasmine.createSpy('workspaceId').and.returnValue('workspace-1'),
      restaurantId: jasmine.createSpy('restaurantId').and.returnValue('restaurant-1'),
      optionsError: jasmine.createSpy('optionsError').and.returnValue(null),
      contextChanged$: new Subject<void>(),
    };
    TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [
        { provide: RestaurantOutletAdminApiService, useValue: api },
        { provide: AccessApiService, useValue: accessApi },
        { provide: CapabilityService, useValue: capabilities },
        { provide: TenantContextService, useValue: tenant },
        { provide: TenantContextOptionsService, useValue: { loadAvailable: () => of(true) } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: Router, useValue: router },
      ],
    });
    fixture = TestBed.createComponent(AdminComponent);
    component = fixture.componentInstance;
  });

  it('loads canonical API list data rather than seeded local administration data', () => {
    expect(api.listRestaurants).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      sortBy: 'name',
      sortOrder: 'asc',
      organizationId: 'organization-1',
    });
    expect(component.restaurants()).toEqual([]);
    expect(component.loading()).toBeFalse();
  });

  it('renders the API-backed empty state', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No restaurants are available in this authorized scope.');
    expect(fixture.nativeElement.querySelector('.eyebrow').textContent).toContain('DineMitra');
    expect(fixture.nativeElement.textContent).toContain('All restaurants across DineMitra');
    expect(fixture.nativeElement.textContent).not.toContain('Authorized Organization');
  });

  it('loads the organization-wide list without requiring a selected location', () => {
    tenant.context.and.returnValue({
      organizationId: 'organization-1', workspaceId: null, restaurantId: null, outletId: null,
    });
    tenant.workspaceId.and.returnValue(null);
    tenant.restaurantId.and.returnValue(null);
    api.listRestaurants.calls.reset();

    component.loadCurrentView();
    fixture.detectChanges();

    expect(api.listRestaurants).toHaveBeenCalledOnceWith({
      page: 1, pageSize: 20, sortBy: 'name', sortOrder: 'asc', organizationId: 'organization-1',
    });
    expect(component.error()).toBeNull();
    expect(component.loading()).toBeFalse();
    expect(component.canCreateRestaurant()).toBeTrue();
    const createButton: HTMLButtonElement = fixture.nativeElement.querySelector('.header-actions .primary-btn');
    expect(createButton.disabled).toBeFalse();
    expect(fixture.nativeElement.textContent).not.toContain('Select an authorized workspace in the application context');
    expect(fixture.nativeElement.textContent).toContain('No restaurants are available in this authorized scope.');
    expect(fixture.nativeElement.textContent).not.toContain('Select an authorized location');
  });

  it('renders restaurant list data returned by the administration API', () => {
    api.listRestaurants.and.returnValue(of({
      data: [{
        id: 'restaurant-2',
        workspaceId: 'workspace-1',
        name: 'API Restaurant',
        code: 'API-REST',
        legalName: null,
        status: 'ACTIVE',
        timezone: 'UTC',
        currency: 'USD',
        locale: 'en-US',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    }));
    component.loadCurrentView();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('API Restaurant');
  });

  it('loads persisted restaurant details through the API', async () => {
    api.getRestaurant.and.returnValue(of({
      data: {
        id: 'restaurant-2',
        workspaceId: 'workspace-1',
        name: 'Persisted Restaurant Detail',
        code: 'PERSISTED',
        legalName: null,
        status: 'ACTIVE',
        timezone: 'UTC',
        currency: 'USD',
        locale: 'en-US',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    }));
    component.kind.set('restaurant');
    component.viewMode.set('detail');
    component.loadCurrentView('restaurant-2');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getRestaurant).toHaveBeenCalledWith('restaurant-2');
    expect(component.error()).toBeNull();
    expect(component.restaurantDraft().name).toBe('Persisted Restaurant Detail');
    const nameInput = fixture.nativeElement.querySelector('input[name="restaurantName"]') as HTMLInputElement;
    expect(nameInput.value).toBe('Persisted Restaurant Detail');
  });

  it('loads persisted outlet details through the API', async () => {
    api.getOutlet.and.returnValue(of({
      data: {
        id: 'outlet-2',
        restaurantId: 'restaurant-1',
        name: 'Persisted Outlet Detail',
        code: 'OUT-PERSISTED',
        addressLine1: '1 Main Street',
        addressLine2: null,
        city: 'Pune',
        state: null,
        country: 'India',
        postalCode: null,
        phone: null,
        email: null,
        status: 'ACTIVE',
        timezone: 'UTC',
        currency: 'INR',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    }));
    component.kind.set('outlet');
    component.viewMode.set('detail');
    component.loadCurrentView('outlet-2');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getOutlet).toHaveBeenCalledWith('outlet-2');
    expect(component.error()).toBeNull();
    expect(component.outletDraft().name).toBe('Persisted Outlet Detail');
    const nameInput = fixture.nativeElement.querySelector('input[name="outletName"]') as HTMLInputElement;
    expect(nameInput.value).toBe('Persisted Outlet Detail');
  });

  it('loads the next page when the pagination control is selected', () => {
    api.listRestaurants.and.returnValue(of({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 21, totalPages: 2 },
    }));
    component.loadCurrentView();
    fixture.detectChanges();
    const nextPage = fixture.nativeElement.querySelector('.pagination button:last-child') as HTMLButtonElement;
    nextPage.click();

    expect(api.listRestaurants).toHaveBeenCalledWith(jasmine.objectContaining({ page: 2 }));
  });

  it('renders API failures as an alert instead of an empty result', () => {
    api.listRestaurants.and.returnValue(throwError(() => new Error('service unavailable')));
    component.loadCurrentView();
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement | null;
    expect(alert?.textContent).toContain('The service could not be reached.');
    expect(fixture.nativeElement.textContent).not.toContain('No restaurants are available in this authorized scope.');
  });

  it('does not show success when the API mutation fails', () => {
    router.url = '/restaurant/new';
    component.syncRoute();
    api.createRestaurant.and.returnValue(throwError(() => new Error('network failure')));
    component.setRestaurantField('name', 'New Restaurant');
    component.setRestaurantField('code', 'NEW');
    component.setRestaurantField('timezone', 'UTC');
    component.setRestaurantField('currency', 'USD');
    component.setRestaurantField('locale', 'en-US');
    component.saveRestaurant();

    expect(component.success()).toBeNull();
    expect(component.error()).toBe('The service could not be reached. Check your connection and try again.');
    expect(component.saving()).toBeFalse();
  });

  it('requires a workspace in the form, not the global application context, before submitting', () => {
    tenant.workspaceId.and.returnValue(null);
    tenant.context.and.returnValue({
      organizationId: 'organization-1',
      workspaceId: null,
      restaurantId: null,
      outletId: null,
    });
    router.url = '/restaurant/new';
    component.syncRoute();
    component.saveRestaurant();

    expect(api.createRestaurant).not.toHaveBeenCalled();
    expect(component.error()).toBe('Choose a workspace where you have permission to create a restaurant.');
    expect(component.saving()).toBeFalse();
  });

  it('rejects direct outlet creation without a selected restaurant before submitting', () => {
    tenant.restaurantId.and.returnValue(null);
    tenant.context.and.returnValue({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: null,
      outletId: null,
    });
    router.url = '/outlets/new';
    component.syncRoute();
    component.saveOutlet();

    expect(api.createOutlet).not.toHaveBeenCalled();
    expect(component.error()).toBe('Select an authorized restaurant before creating an outlet.');
    expect(component.saving()).toBeFalse();
  });

  it('creates a restaurant in the selected workspace and navigates to its persisted detail', () => {
    router.url = '/restaurant/new';
    component.syncRoute();
    const created = {
      id: 'restaurant-2',
      workspaceId: 'workspace-1',
      name: 'Created Restaurant',
      code: 'CREATED',
      legalName: null,
      status: 'ACTIVE' as const,
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    api.createRestaurant.and.returnValue(of({ data: created }));
    component.setRestaurantField('name', created.name);
    component.setRestaurantField('code', created.code);
    component.setRestaurantField('timezone', created.timezone);
    component.setRestaurantField('currency', created.currency);
    component.setRestaurantField('locale', created.locale);
    component.saveRestaurant();

    expect(api.createRestaurant).toHaveBeenCalledWith(jasmine.objectContaining({
      workspaceId: 'workspace-1',
      name: 'Created Restaurant',
    }));
    expect(router.navigateByUrl).toHaveBeenCalledWith('/restaurant/restaurant-2');
    expect(component.success()).toBe('Restaurant created.');
  });

  it('creates an outlet under the selected restaurant and navigates to its persisted detail', () => {
    router.url = '/outlets/new';
    component.syncRoute();
    const created = {
      id: 'outlet-2',
      restaurantId: 'restaurant-1',
      name: 'Created Outlet',
      code: 'OUT-CREATED',
      addressLine1: '1 Main Street',
      addressLine2: null,
      city: 'Pune',
      state: null,
      country: 'India',
      postalCode: null,
      phone: null,
      email: null,
      status: 'ACTIVE' as const,
      timezone: 'UTC',
      currency: 'INR',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    api.createOutlet.and.returnValue(of({ data: created }));
    component.setOutletField('name', created.name);
    component.setOutletField('code', created.code);
    component.setOutletField('addressLine1', created.addressLine1);
    component.setOutletField('city', created.city);
    component.setOutletField('country', created.country);
    component.setOutletField('timezone', created.timezone);
    component.setOutletField('currency', created.currency);
    component.saveOutlet();

    expect(api.createOutlet).toHaveBeenCalledWith(jasmine.objectContaining({
      restaurantId: 'restaurant-1',
      name: 'Created Outlet',
    }));
    expect(router.navigateByUrl).toHaveBeenCalledWith('/outlets/outlet-2');
    expect(component.success()).toBe('Outlet created.');
  });

  it('reloads saved record data from the API after a successful update', () => {
    const restaurant = {
      id: 'restaurant-1',
      workspaceId: 'workspace-1',
      name: 'Before',
      code: 'BEFORE',
      legalName: null,
      status: 'ACTIVE' as const,
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    api.getRestaurant.and.returnValue(of({ data: restaurant }));
    router.url = '/restaurant/restaurant-1/edit';
    component.syncRoute();
    api.updateRestaurant.and.returnValue(of({ data: { ...restaurant, name: 'After' } }));
    api.getRestaurant.and.returnValue(of({ data: { ...restaurant, name: 'After' } }));
    component.setRestaurantField('name', 'After');
    component.saveRestaurant();

    expect(api.updateRestaurant).toHaveBeenCalled();
    expect(api.getRestaurant).toHaveBeenCalledTimes(2);
    expect(component.restaurantDraft().name).toBe('After');
    expect(component.success()).toBe('Restaurant updated.');
  });

  it('loads the outlets and users of the viewed restaurant on the detail page', async () => {
    api.getRestaurant.and.returnValue(of({
      data: {
        id: 'restaurant-2',
        workspaceId: 'workspace-1',
        name: 'Detail Restaurant',
        code: 'DETAIL',
        legalName: null,
        status: 'ACTIVE',
        timezone: 'UTC',
        currency: 'USD',
        locale: 'en-US',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    }));
    api.listOutletsForRestaurant.and.returnValue(of({
      data: [{
        id: 'outlet-9',
        restaurantId: 'restaurant-2',
        name: 'Detail Outlet',
        code: 'OUT-DETAIL',
        addressLine1: '1 Main Street',
        addressLine2: null,
        city: 'Pune',
        state: null,
        country: 'India',
        postalCode: null,
        phone: null,
        email: null,
        status: 'ACTIVE',
        timezone: 'UTC',
        currency: 'INR',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    }));
    accessApi.listUsers.and.returnValue(of({
      data: [{
        id: 'user-9',
        organizationId: 'organization-1',
        email: 'assigned@example.com',
        firstName: 'Assigned',
        lastName: 'User',
        displayName: 'Assigned User',
        phone: null,
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    }));
    router.url = '/restaurant/restaurant-2';
    component.syncRoute();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.listOutletsForRestaurant).toHaveBeenCalledWith('restaurant-2', { page: 1, pageSize: 100 });
    expect(accessApi.listUsers).toHaveBeenCalledWith({ page: 1, pageSize: 100, restaurantId: 'restaurant-2' });
    expect(fixture.nativeElement.textContent).toContain('Detail Outlet');
    expect(fixture.nativeElement.textContent).toContain('assigned@example.com');
  });

  it('does not load restaurant users or outlets without the read capabilities', () => {
    capabilities.can.and.returnValue(false);
    api.getRestaurant.and.returnValue(of({
      data: {
        id: 'restaurant-2',
        workspaceId: 'workspace-1',
        name: 'Detail Restaurant',
        code: 'DETAIL',
        legalName: null,
        status: 'ACTIVE',
        timezone: 'UTC',
        currency: 'USD',
        locale: 'en-US',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    }));
    router.url = '/restaurant/restaurant-2';
    component.syncRoute();
    fixture.detectChanges();

    expect(api.listOutletsForRestaurant).not.toHaveBeenCalled();
    expect(accessApi.listUsers).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).not.toContain('Users with access');
  });

  it('disables restaurant creation for users without the create capability', () => {
    capabilities.canForScope.and.returnValue(false);
    capabilities.canAtScope.and.returnValue(false);
    fixture.detectChanges();

    const createButton = fixture.nativeElement.querySelector('.header-actions .primary-btn') as HTMLButtonElement;
    expect(component.canCreateRestaurant()).toBeFalse();
    expect(createButton.disabled).toBeTrue();
  });

  it('lets organization administrators choose the parent workspace without changing the global context', async () => {
    tenant.workspaceId.and.returnValue(null);
    tenant.restaurantId.and.returnValue(null);
    tenant.context.and.returnValue({
      organizationId: 'organization-1', workspaceId: null, restaurantId: null, outletId: null,
    });
    tenant.workspaces.and.returnValue([
      { id: 'workspace-1', name: 'First Workspace', organizationId: 'organization-1', status: 'ACTIVE' },
      { id: 'workspace-2', name: 'Second Workspace', organizationId: 'organization-1', status: 'ACTIVE' },
      { id: 'foreign-workspace', name: 'Other Organization', organizationId: 'organization-2', status: 'ACTIVE' },
      { id: 'inactive-workspace', name: 'Inactive Workspace', organizationId: 'organization-1', status: 'INACTIVE' },
    ]);
    router.url = '/restaurant/new';
    component.syncRoute();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[name="restaurantWorkspace"]');
    expect([...select.options].map((option) => option.value)).toEqual(['', 'workspace-1', 'workspace-2']);
    expect(component.canSubmitRestaurantCreation()).toBeFalse();
    select.value = 'workspace-2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.restaurantDraft().workspaceId).toBe('workspace-2');
    expect(component.canSubmitRestaurantCreation()).toBeTrue();
    expect(tenant.context().workspaceId).toBeNull();
    expect(capabilities.canAtScope).toHaveBeenCalledWith(
      { domain: 'restaurants', action: 'CREATE', scope: 'WORKSPACE' }, 'ORGANIZATION', 'organization-1',
    );
    api.createRestaurant.and.returnValue(throwError(() => new Error('test failure')));
    component.saveRestaurant();
    expect(api.createRestaurant).toHaveBeenCalledWith(jasmine.objectContaining({ workspaceId: 'workspace-2' }));
    expect(component.saving()).toBeFalse();
  });

  it('keeps workspace-scoped creators limited to their selected authorized workspace', () => {
    capabilities.canAtScope.and.returnValue(false);
    capabilities.canForScope.and.callFake((required, id) =>
      required.domain === 'restaurants' && required.action === 'CREATE' && id === 'workspace-1');
    tenant.workspaces.and.returnValue([
      { id: 'workspace-1', name: 'First', organizationId: 'organization-1', status: 'ACTIVE' },
      { id: 'workspace-2', name: 'Second', organizationId: 'organization-1', status: 'ACTIVE' },
    ]);
    router.url = '/restaurant/new';
    component.syncRoute();
    expect(component.creatableWorkspaces().map((workspace) => workspace.id)).toEqual(['workspace-1']);
    component.setRestaurantField('workspaceId', 'workspace-2');
    component.saveRestaurant();
    expect(api.createRestaurant).not.toHaveBeenCalled();
    expect(component.error()).toContain('permission');
  });

  it('blocks tampered workspace IDs even when the viewer has organization creation access', () => {
    router.url = '/restaurant/new';
    component.syncRoute();
    component.setRestaurantField('workspaceId', 'not-an-authorized-workspace');
    component.saveRestaurant();
    expect(api.createRestaurant).not.toHaveBeenCalled();
    expect(component.canSubmitRestaurantCreation()).toBeFalse();
    expect(component.error()).toContain('permission');
  });

  it('disables direct-entry form editing and submission when CREATE is denied', () => {
    capabilities.canAtScope.and.returnValue(false);
    capabilities.canForScope.and.returnValue(false);
    router.url = '/restaurant/new';
    component.syncRoute();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('fieldset').disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('button[form="admin-record-form"]').disabled).toBeTrue();
    component.saveRestaurant();
    expect(api.createRestaurant).not.toHaveBeenCalled();
    expect(component.error()).toContain('permission');
  });

  it('explains why creation is unavailable when there are no authorized workspaces', () => {
    tenant.workspaces.and.returnValue([]);
    fixture.detectChanges();
    expect(component.canCreateRestaurant()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('No authorized workspace is available');
  });

  it('keeps creation disabled while permissions load and surfaces a failed capability check', () => {
    const pending = new Subject<boolean>();
    capabilities.loadForScope.and.returnValue(pending);
    tenant.contextChanged$.next();
    fixture.detectChanges();
    expect(component.canCreateRestaurant()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Checking restaurant creation permissions');
    pending.next(false);
    pending.complete();
    fixture.detectChanges();
    expect(component.canCreateRestaurant()).toBeFalse();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('could not be verified');
  });

  it('handles synchronous API validation failures without getting stuck in a saving state', () => {
    router.url = '/restaurant/new';
    component.syncRoute();
    api.createRestaurant.and.throwError('Invalid parent');
    component.saveRestaurant();
    expect(component.saving()).toBeFalse();
    expect(component.success()).toBeNull();
    expect(component.error()).not.toBeNull();
  });
});
