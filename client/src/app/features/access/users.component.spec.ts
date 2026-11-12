import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, UrlSegment } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService, AccessPermission, AccessRole, AccessUser } from './access-api.service';
import { UsersComponent } from './users.component';

describe('UsersComponent', () => {
  let fixture: ComponentFixture<UsersComponent>;
  let api: jasmine.SpyObj<AccessApiService>;
  let capabilities: jasmine.SpyObj<CapabilityService>;
  let routeSegments: BehaviorSubject<UrlSegment[]>;
  let routeSnapshot: { paramMap: ReturnType<typeof convertToParamMap> };
  let tenant: {
    contextChanged$: Subject<void>;
    context: () => { organizationId: string; workspaceId: null; restaurantId: null; outletId: null };
    organizationId: () => string;
    authorizedRestaurants: () => Array<{ id: string; name: string }>;
    authorizedOutlets: () => Array<{ id: string; restaurantId: string }>;
  };
  let user: AccessUser;
  const permissions: AccessPermission[] = [
    { id: 'read', domain: 'orders', action: 'READ', scope: 'RESTAURANT', name: 'Orders read', code: 'orders.read.restaurant', description: null, status: 'ACTIVE' },
    { id: 'create', domain: 'orders', action: 'CREATE', scope: 'RESTAURANT', name: 'Orders create', code: 'orders.create.restaurant', description: null, status: 'ACTIVE' },
    { id: 'other', domain: 'payments', action: 'READ', scope: 'OUTLET', name: 'Payments read', code: 'payments.read.outlet', description: null, status: 'ACTIVE' },
  ];

  beforeEach(async () => {
    routeSegments = new BehaviorSubject<UrlSegment[]>([]);
    routeSnapshot = { paramMap: convertToParamMap({}) };
    capabilities = jasmine.createSpyObj<CapabilityService>('CapabilityService', ['loadForScope', 'canForScope', 'refreshCapabilities']);
    capabilities.loadForScope.and.returnValue(of(true));
    capabilities.canForScope.and.returnValue(true);
    capabilities.refreshCapabilities.and.returnValue(of(true));
    api = jasmine.createSpyObj<AccessApiService>('AccessApiService', ['listUsers', 'listRoles', 'getUser', 'listPermissions']);
    api.listUsers.and.returnValue(of({
      data: [{
        id: 'user-1',
        organizationId: 'organization-1',
        email: 'ada@example.test',
        firstName: 'Ada',
        lastName: 'Lovelace',
        displayName: 'Ada Lovelace',
        phone: null,
        status: 'INVITED',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      } satisfies AccessUser],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    }));
    api.listRoles.and.returnValue(of({ data: [] satisfies AccessRole[], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } }));
    user = {
      id: 'user-1', organizationId: 'organization-1', email: 'ada@example.test', firstName: 'Ada',
      lastName: 'Lovelace', displayName: 'Ada Lovelace', phone: null, status: 'ACTIVE',
      createdAt: '', updatedAt: '',
      effectivePermissions: [
        { scopeType: 'RESTAURANT', scopeId: 'restaurant-1', capabilities: [{ domain: 'orders', action: 'READ', scope: 'RESTAURANT' }] },
        { scopeType: 'OUTLET', scopeId: 'outlet-2', capabilities: [{ domain: 'payments', action: 'READ', scope: 'OUTLET' }] },
      ],
    };
    api.getUser.and.returnValue(of(user));
    api.listPermissions.and.returnValue(of(permissions));
    tenant = {
      contextChanged$: new Subject<void>(),
      context: () => ({ organizationId: 'organization-1', workspaceId: null, restaurantId: null, outletId: null }),
      organizationId: () => 'organization-1',
      authorizedRestaurants: () => [],
      authorizedOutlets: () => [],
    };

    await TestBed.configureTestingModule({
      imports: [UsersComponent],
      providers: [
        provideRouter([]),
        { provide: AccessApiService, useValue: api },
        { provide: TenantContextService, useValue: tenant },
        { provide: CapabilityService, useValue: capabilities },
        { provide: ActivatedRoute, useValue: { url: routeSegments, snapshot: routeSnapshot } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UsersComponent);
    fixture.detectChanges();
  });

  it('loads user records and pagination from the access API', () => {
    expect(api.listUsers).toHaveBeenCalledWith({ page: 1, pageSize: 20, search: '', status: '' });
    expect(fixture.componentInstance.users().map((user) => user.id)).toEqual(['user-1']);
    expect(fixture.componentInstance.totalUsers()).toBe(1);
  });

  function showUser(): void {
    routeSnapshot.paramMap = convertToParamMap({ id: 'user-1' });
    routeSegments.next([new UrlSegment('users', {}), new UrlSegment('user-1', {})]);
    fixture.detectChanges();
  }

  it('renders granted and ungranted permissions in a disabled matrix for each assignment scope', () => {
    showUser();
    const component = fixture.componentInstance;
    expect(api.listPermissions).toHaveBeenCalledTimes(1);
    expect(component.effectivePermissionMatrices().map((scope) => scope.scopeId)).toEqual(['restaurant-1', 'outlet-2']);
    expect(component.effectivePermissionMatrices()[0].entries.find((entry) => entry.id === 'read')?.checked).toBeTrue();
    expect(component.effectivePermissionMatrices()[0].entries.find((entry) => entry.id === 'create')?.checked).toBeFalse();
    expect(component.effectivePermissionMatrices()[0].entries.find((entry) => entry.id === 'other')?.checked).toBeFalse();
    expect(component.effectivePermissionMatrices()[1].entries.find((entry) => entry.id === 'other')?.checked).toBeTrue();
    const switches: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('[role="switch"]');
    expect(switches.length).toBeGreaterThan(0);
    expect([...switches].every((item) => item.disabled)).toBeTrue();
    switches[0].click();
    expect(component.selectedUser()).toEqual(user);
    expect(fixture.nativeElement.textContent).toContain('These toggles are read-only');
  });

  it('reflects inherited capabilities without confusing a different assignment resource', () => {
    user.effectivePermissions = [{
      scopeType: 'RESTAURANT', scopeId: 'restaurant-1',
      capabilities: [{ domain: 'orders', action: 'READ', scope: 'ORGANIZATION' }],
    }];
    showUser();
    expect(fixture.componentInstance.effectivePermissionMatrices()[0].entries.find((entry) => entry.id === 'read')?.checked).toBeTrue();
    expect(fixture.componentInstance.effectivePermissionMatrices()[0].entries.find((entry) => entry.id === 'create')?.checked).toBeFalse();
  });

  it('shows effective permissions read-only without fetching an unauthorized catalog', () => {
    capabilities.canForScope.and.returnValue(false);
    showUser();
    expect(api.listPermissions).not.toHaveBeenCalled();
    expect(fixture.componentInstance.permissionCatalogNotice()).toContain('cannot view the full permission catalog');
    expect(fixture.componentInstance.effectivePermissionMatrices()[0].entries.length).toBe(1);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[role="switch"]');
    expect(button.disabled).toBeTrue();
  });

  it('reports catalog failures explicitly without inventing denied permissions or losing effective access', () => {
    api.listPermissions.and.returnValue(throwError(() => new Error('Catalog unavailable')));
    showUser();
    expect(fixture.componentInstance.permissionCatalogNotice()).toContain('could not be loaded');
    expect(fixture.componentInstance.permissionCatalogLoading()).toBeFalse();
    expect(fixture.componentInstance.effectivePermissionMatrices()[0].entries.length).toBe(1);
  });

  it('shows an explicit empty state when the server returns no effective permissions', () => {
    user.effectivePermissions = [];
    showUser();
    expect(fixture.nativeElement.textContent).toContain('No effective permissions are available for this account');
    expect(fixture.nativeElement.querySelector('[role="switch"]')).toBeNull();
  });

  it('shows the assigned restaurant name in user details from authorized tenant options', () => {
    user.roleAssignments = [{
      assignment: {
        id: 'assignment-1',
        userId: 'user-1',
        roleId: 'role-1',
        scopeType: 'RESTAURANT',
        scopeId: 'restaurant-1',
      },
      role: {
        id: 'role-1',
        organizationId: 'organization-1',
        name: 'Restaurant Manager',
        code: 'RESTAURANT_MANAGER',
        description: null,
        status: 'ACTIVE',
      },
    }];
    tenant.authorizedRestaurants = () => [{ id: 'restaurant-1', name: 'Royal Spice West' }];
    showUser();
    expect(fixture.nativeElement.textContent).toContain('Assigned restaurant');
    expect(fixture.nativeElement.textContent).toContain('Royal Spice West');
  });
});
