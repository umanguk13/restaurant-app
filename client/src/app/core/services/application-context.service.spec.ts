import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';
import { CapabilityService } from '../auth/capability.service';
import { AuthService } from './auth.service';
import { TenantContextOptionsService } from './tenant-context-options.service';
import { TenantContextService } from './tenant-context.service';
import { RealtimeService } from '../realtime/realtime.service';
import { ApplicationContextService } from './application-context.service';

describe('ApplicationContextService', () => {
  let service: ApplicationContextService;
  let tenant: TenantContextService;
  let options: jasmine.SpyObj<TenantContextOptionsService>;
  let capabilities: jasmine.SpyObj<Pick<CapabilityService, 'loadForCurrentContext' | 'refresh'>>;
  let realtime: jasmine.SpyObj<RealtimeService>;
  let sessionChanges: Subject<'authenticated' | 'loggedOut'>;
  let optionsAuthorizationDenied: ReturnType<typeof signal<boolean>>;
  let capabilitiesAuthorizationDenied: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    tenant = new TenantContextService();
    sessionChanges = new Subject<'authenticated' | 'loggedOut'>();
    options = jasmine.createSpyObj<TenantContextOptionsService>('TenantContextOptionsService', ['loadAvailable']);
    capabilities = jasmine.createSpyObj<Pick<CapabilityService, 'loadForCurrentContext' | 'refresh'>>(
      'CapabilityService', ['loadForCurrentContext', 'refresh'],
    );
    realtime = jasmine.createSpyObj<RealtimeService>('RealtimeService', ['connect', 'disconnect']);
    options.loadAvailable.and.returnValue(of(true));
    capabilities.loadForCurrentContext.and.returnValue(of(true));
    capabilities.refresh.and.returnValue(of(true));
    optionsAuthorizationDenied = signal(false);
    capabilitiesAuthorizationDenied = signal(false);

    TestBed.configureTestingModule({
      providers: [
        ApplicationContextService,
        { provide: AuthService, useValue: { status: () => 'authenticated', sessionChanges$: sessionChanges } },
        { provide: TenantContextService, useValue: tenant },
        { provide: TenantContextOptionsService, useValue: { ...options, authorizationDenied: optionsAuthorizationDenied } },
        {
          provide: CapabilityService,
          useValue: {
            ...capabilities,
            capabilities: signal([{ domain: 'orders', action: 'READ', scope: 'RESTAURANT' as const }]),
            authorizationDenied: capabilitiesAuthorizationDenied,
          },
        },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
    service = TestBed.inject(ApplicationContextService);
    tenant.initializeFromUser({
      id: 'user-1',
      organizationId: 'organization-1',
      email: 'user@example.test',
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
    });
    const timestamp = new Date().toISOString();
    const tenantOptions = {
      organizations: [{ id: 'organization-1', name: 'Organization', code: 'ORG', status: 'ACTIVE' as const, createdAt: timestamp, updatedAt: timestamp }],
      workspaces: [{ id: 'workspace-1', organizationId: 'organization-1', name: 'Workspace', code: 'WS', status: 'ACTIVE' as const, createdAt: timestamp, updatedAt: timestamp }],
      restaurants: [{ id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant', code: 'REST', status: 'ACTIVE' as const, timeZone: 'UTC', currency: 'USD', createdAt: timestamp, updatedAt: timestamp }],
      outlets: [],
    };
    tenant.setContextOptions(tenantOptions);
    tenant.selectWorkspace('workspace-1');
    tenant.setContextOptions(tenantOptions);
    tenant.selectRestaurant('restaurant-1');
  });

  it('loads authorized options before capabilities and only then connects realtime', () => {
    const initialized: boolean[] = [];
    service.initialize().subscribe((ready) => initialized.push(ready));

    expect(options.loadAvailable).toHaveBeenCalledOnceWith(true);
    expect(capabilities.loadForCurrentContext).toHaveBeenCalledTimes(1);
    expect(initialized).toEqual([true]);
    expect(service.state()).toBe('ready');
    expect(realtime.connect).toHaveBeenCalledOnceWith({
      restaurantId: 'restaurant-1',
      outletId: null,
    });
  });

  it('fails closed and does not connect when capability loading fails', () => {
    capabilities.loadForCurrentContext.and.returnValue(of(false));
    let ready: boolean | undefined;
    service.initialize().subscribe((value) => ready = value);

    expect(ready).toBeFalse();
    expect(service.failureKind()).toBe('capabilities');
    expect(service.state()).toBe('error');
    expect(realtime.connect).not.toHaveBeenCalled();
    expect(realtime.disconnect).toHaveBeenCalled();
  });

  it('does not load capabilities or connect when no authorized context options are available', () => {
    options.loadAvailable.and.returnValue(of(false));
    let ready: boolean | undefined;
    service.initialize().subscribe((value) => ready = value);

    expect(ready).toBeFalse();
    expect(service.failureKind()).toBe('options');
    expect(capabilities.loadForCurrentContext).not.toHaveBeenCalled();
    expect(realtime.connect).not.toHaveBeenCalled();
  });

  it('classifies a forbidden context-options response as authorization denial', () => {
    options.loadAvailable.and.returnValue(of(false));
    optionsAuthorizationDenied.set(true);

    service.initialize().subscribe((ready) => expect(ready).toBeFalse());

    expect(service.failureKind()).toBe('authorization');
    expect(service.state()).toBe('error');
    expect(capabilities.loadForCurrentContext).not.toHaveBeenCalled();
    expect(realtime.connect).not.toHaveBeenCalled();
  });

  it('classifies a forbidden capabilities response as authorization denial', () => {
    capabilities.loadForCurrentContext.and.returnValue(of(false));
    capabilitiesAuthorizationDenied.set(true);

    service.initialize().subscribe((ready) => expect(ready).toBeFalse());

    expect(service.failureKind()).toBe('authorization');
    expect(service.state()).toBe('error');
    expect(realtime.connect).not.toHaveBeenCalled();
  });

  it('disconnects and refreshes authorization after a context change', () => {
    service.initialize().subscribe();
    realtime.disconnect.calls.reset();
    realtime.connect.calls.reset();
    options.loadAvailable.calls.reset();

    service.selectRestaurant(null).subscribe();

    expect(realtime.disconnect).toHaveBeenCalled();
    expect(options.loadAvailable).toHaveBeenCalledOnceWith();
    expect(capabilities.refresh).toHaveBeenCalledTimes(1);
    expect(service.state()).toBe('ready');
    expect(realtime.connect).not.toHaveBeenCalled();
  });

  it('reconnects realtime at the selected outlet after authorization refresh succeeds', () => {
    service.initialize().subscribe();
    realtime.disconnect.calls.reset();
    realtime.connect.calls.reset();
    tenant.setOutlets([{
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
      name: 'Outlet',
      code: 'OUT',
      status: 'ACTIVE',
      timezone: 'UTC',
      createdAt: '',
      updatedAt: '',
    }]);

    service.selectOutlet('outlet-1').subscribe();

    expect(realtime.disconnect).toHaveBeenCalled();
    expect(capabilities.refresh).toHaveBeenCalledOnceWith();
    expect(realtime.connect).toHaveBeenCalledOnceWith({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    });
  });

  it('ignores a stale context transition response after a newer selection completes', () => {
    service.initialize().subscribe();
    tenant.setOutlets([{
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
      name: 'Outlet',
      code: 'OUT',
      status: 'ACTIVE',
      timezone: 'UTC',
      createdAt: '',
      updatedAt: '',
    }]);
    const staleOptions = new Subject<boolean>();
    const currentOptions = new Subject<boolean>();
    options.loadAvailable.and.returnValues(staleOptions, currentOptions);

    service.selectOutlet('outlet-1').subscribe();
    service.selectRestaurant(null).subscribe();
    currentOptions.next(true);
    currentOptions.complete();
    staleOptions.next(false);
    staleOptions.complete();

    expect(service.state()).toBe('ready');
    expect(service.error()).toBeNull();
    expect(tenant.context().restaurantId).toBeNull();
    expect(tenant.context().outletId).toBeNull();
  });

  it('reloads authorized context after the authenticated session changes', () => {
    service.initialize().subscribe();
    options.loadAvailable.calls.reset();
    capabilities.loadForCurrentContext.calls.reset();
    realtime.connect.calls.reset();

    sessionChanges.next('loggedOut');
    expect(service.state()).toBe('idle');
    expect(realtime.disconnect).toHaveBeenCalled();

    tenant.clear();
    tenant.initializeFromUser({
      id: 'user-2',
      organizationId: 'organization-2',
      email: 'other@example.test',
      firstName: 'Other',
      lastName: 'User',
      status: 'ACTIVE',
    });
    sessionChanges.next('authenticated');
    service.initialize().subscribe();

    expect(options.loadAvailable).toHaveBeenCalledOnceWith(true);
    expect(capabilities.loadForCurrentContext).toHaveBeenCalledTimes(1);
    expect(service.state()).toBe('ready');
    expect(realtime.connect).not.toHaveBeenCalled();
  });
});
