import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router, provideRouter, UrlSegment } from '@angular/router';
import { signal } from '@angular/core';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService, AccessPermission, AccessRole } from '../access/access-api.service';
import { RolesComponent } from './roles.component';

describe('RolesComponent', () => {
  let fixture: ComponentFixture<RolesComponent>;
  let api: jasmine.SpyObj<AccessApiService>;
  let capabilities: jasmine.SpyObj<CapabilityService>;
  let routeSegments: BehaviorSubject<UrlSegment[]>;
  let routeSnapshot: { paramMap: ReturnType<typeof convertToParamMap> };
  const grants = signal(true);
  const permissions: AccessPermission[] = [
    { id: 'read', domain: 'orders', action: 'READ', scope: 'RESTAURANT', name: 'Orders read', code: 'orders.read.restaurant', description: null, status: 'ACTIVE' },
    { id: 'update', domain: 'orders', action: 'UPDATE', scope: 'RESTAURANT', name: 'Orders update', code: 'orders.update.restaurant', description: null, status: 'ACTIVE' },
    { id: 'place', domain: 'orders', action: 'PLACE', scope: 'RESTAURANT', name: 'Orders place', code: 'orders.place.restaurant', description: null, status: 'ACTIVE' },
  ];

  beforeEach(async () => {
    grants.set(true);
    routeSegments = new BehaviorSubject<UrlSegment[]>([]);
    routeSnapshot = { paramMap: convertToParamMap({}) };
    capabilities = jasmine.createSpyObj<CapabilityService>('CapabilityService', [
      'loadForScope', 'canForScope', 'canAtScope', 'refreshCapabilities',
    ]);
    capabilities.loadForScope.and.returnValue(of(true));
    capabilities.canForScope.and.callFake(() => grants());
    capabilities.canAtScope.and.callFake(() => grants());
    capabilities.refreshCapabilities.and.returnValue(of(true));
    api = jasmine.createSpyObj<AccessApiService>('AccessApiService', [
      'listRoles', 'getRole', 'listPermissions', 'listRolePermissions',
      'updateRole', 'createRole', 'assignRolePermission', 'removeRolePermission',
    ]);
    api.listRoles.and.returnValue(of({
      data: [{
        id: 'role-1',
        organizationId: 'organization-1',
        name: 'Manager',
        code: 'manager',
        description: null,
        status: 'ACTIVE',
      } satisfies AccessRole],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    }));
    api.getRole.and.returnValue(of({
      id: 'role-1', organizationId: 'organization-1', name: 'Manager', code: 'manager', description: null, status: 'ACTIVE',
    }));
    api.listPermissions.and.returnValue(of(permissions));
    api.listRolePermissions.and.returnValue(of([{ permission: permissions[0], assignment: {
      id: 'assignment-1', roleId: 'role-1', permissionId: 'read',
    } }]));

    await TestBed.configureTestingModule({
      imports: [RolesComponent],
      providers: [
        provideRouter([]),
        { provide: AccessApiService, useValue: api },
        { provide: TenantContextService, useValue: { contextChanged$: new Subject<void>(), context: () => ({ organizationId: 'organization-1', workspaceId: null, restaurantId: null, outletId: null }), organizationId: () => 'organization-1' } },
        { provide: CapabilityService, useValue: capabilities },
        { provide: ActivatedRoute, useValue: { url: routeSegments, snapshot: routeSnapshot } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RolesComponent);
    fixture.detectChanges();
  });

  it('loads organization roles from the access API', () => {
    expect(api.listRoles).toHaveBeenCalledWith({ page: 1, pageSize: 100, search: '' });
    expect(fixture.componentInstance.roles().map((role) => role.id)).toEqual(['role-1']);
  });

  it('applies the page spacing and button layout to the classes used by the routed template', () => {
    const page: HTMLElement = fixture.nativeElement.querySelector('.access-page');
    const header: HTMLElement = page.querySelector('.page-header')!;
    const create: HTMLAnchorElement = header.querySelector('.primary-btn')!;
    expect(getComputedStyle(page).display).toBe('grid');
    expect(getComputedStyle(page).rowGap).toBe('20px');
    expect(getComputedStyle(header).display).toBe('flex');
    expect(getComputedStyle(create).display).toBe('flex');
    expect(create.getBoundingClientRect().height).toBeGreaterThanOrEqual(42);
    expect(getComputedStyle(create).textDecorationLine).toBe('none');
    const cell: HTMLTableCellElement = page.querySelector('tbody td:last-child')!;
    expect(getComputedStyle(cell).display).toBe('table-cell');
    expect(cell.querySelector('.row-actions')).not.toBeNull();
  });

  it('renders separated, semantic role metadata and read-only permissions in the detail layout', () => {
    const component = fixture.componentInstance;
    component.role.set({ ...component.roles()[0], code: 'INITIAL_ADMIN' });
    component.mode.set('detail');
    component.permissions.set(permissions);
    fixture.detectChanges();

    const metadata: HTMLDListElement = fixture.nativeElement.querySelector('dl.meta-grid');
    expect(getComputedStyle(metadata).display).toBe('grid');
    expect([...metadata.querySelectorAll('dt')].map((item) => item.textContent?.trim()))
      .toEqual(['Role code', 'Definition scope', 'Status']);
    expect(metadata.querySelector('dd')?.textContent).toBe('INITIAL_ADMIN');
    expect(metadata.querySelector('select')).toBeNull();
    const panel: HTMLElement = fixture.nativeElement.querySelector('.panel');
    expect(getComputedStyle(panel).rowGap).toBe('20px');
    const switches: NodeListOf<HTMLButtonElement> = panel.querySelectorAll('[role="switch"]');
    expect([...switches].every((item) => item.disabled)).toBeTrue();
  });

  it('lays out create/edit fields with separate labels and preserves the status label association', () => {
    editRole();
    const form: HTMLFormElement = fixture.nativeElement.querySelector('.form-grid');
    const nameLabel: HTMLLabelElement = form.querySelector('label')!;
    expect(getComputedStyle(form).display).toBe('grid');
    expect(getComputedStyle(nameLabel).display).toBe('grid');
    expect(getComputedStyle(nameLabel).rowGap).toBe('8px');
    fixture.componentInstance.mode.set('detail');
    fixture.detectChanges();
    const status: HTMLSelectElement = fixture.nativeElement.querySelector('#role-status');
    expect(status.labels?.[0].textContent).toBe('Change status');
  });

  function editRole(): RolesComponent {
    const component = fixture.componentInstance;
    component.role.set(component.roles()[0]);
    component.mode.set('edit');
    component.permissions.set(permissions);
    component.draft = { name: 'Manager', code: 'manager', description: '', status: 'ACTIVE' };
    component.originalPermissionIds.set(new Set(['read']));
    component.assignedPermissionIds.set(new Set(['read']));
    fixture.detectChanges();
    return component;
  }

  it('renders assigned and unassigned role actions as editable switches for authorized viewers', () => {
    editRole();
    const read: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Orders - Restaurant - View"]');
    const update: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Orders - Restaurant - Edit"]');
    expect(read.getAttribute('aria-checked')).toBe('true');
    expect(update.getAttribute('aria-checked')).toBe('false');
    expect(read.disabled).toBeFalse();
    update.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.assignedPermissionIds().has('update')).toBeTrue();
    expect(api.assignRolePermission).not.toHaveBeenCalled();
  });

  it('keeps unauthorized switches visible and blocks programmatic edits and saves', () => {
    const component = editRole();
    grants.set(false);
    fixture.detectChanges();
    const switches: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('[role="switch"]');
    expect(switches.length).toBeGreaterThan(0);
    expect([...switches].every((item) => item.disabled)).toBeTrue();
    component.changePermissions({ ids: ['update'], checked: true });
    expect(component.assignedPermissionIds()).toEqual(new Set(['read']));
    expect(component.error()).toContain('do not have permission');
    component.saveRole();
    expect(api.updateRole).not.toHaveBeenCalled();
  });

  it('checks grant and delegation separately from revoke authority', () => {
    const component = editRole();
    capabilities.canForScope.and.callFake((required) => required.domain === 'roles' || required.action === 'REMOVE');
    component.permissions.set([...permissions]);
    expect(component.permissionEntries().find((entry) => entry.id === 'read')?.disabled).toBeFalse();
    expect(component.permissionEntries().find((entry) => entry.id === 'update')?.disabled).toBeTrue();
    capabilities.canForScope.and.returnValue(true);
    capabilities.canAtScope.and.returnValue(false);
    component.permissions.set([...permissions]);
    expect(component.permissionEntries().find((entry) => entry.id === 'update')?.disabled).toBeTrue();
    expect(capabilities.canAtScope).toHaveBeenCalledWith(permissions[1], 'ORGANIZATION', 'organization-1');
  });

  it('protects system roles, detail views, saving, and loading states', () => {
    const component = editRole();
    component.role.set({ ...component.roles()[0], code: 'INITIAL_ADMIN' });
    expect(component.permissionEntries().every((entry) => entry.disabled)).toBeTrue();
    component.role.set(component.roles()[0]);
    component.mode.set('detail');
    expect(component.permissionEntries().every((entry) => entry.disabled)).toBeTrue();
    component.mode.set('edit');
    component.saving.set(true);
    expect(component.permissionEntries().every((entry) => entry.disabled)).toBeTrue();
    component.saving.set(false);
    component.loading.set(true);
    expect(component.permissionEntries().every((entry) => entry.disabled)).toBeTrue();
  });

  it('keeps all actions in a matching feature/scope row when searching', () => {
    const component = editRole();
    component.permissionSearch.set('place');
    expect(component.permissionEntries().map((entry) => entry.id)).toEqual(['read', 'update', 'place']);
    component.permissionSearch.set('no-such-feature');
    expect(component.permissionEntries()).toEqual([]);
  });

  it('saves changed switches through existing grant and revoke APIs only on submit', () => {
    const component = editRole();
    api.updateRole.and.returnValue(of(component.roles()[0]));
    api.assignRolePermission.and.returnValue(of(undefined));
    api.removeRolePermission.and.returnValue(of(undefined));
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component.changePermissions({ ids: ['read'], checked: false });
    component.changePermissions({ ids: ['update'], checked: true });
    expect(api.updateRole).not.toHaveBeenCalled();

    component.saveRole();

    expect(api.assignRolePermission).toHaveBeenCalledOnceWith('role-1', 'update');
    expect(api.removeRolePermission).toHaveBeenCalledOnceWith('role-1', 'read');
    expect(component.saving()).toBeFalse();
    expect(component.notice()).toContain('changes saved');
  });

  it('rejects a pending permission change when authority is revoked before save', () => {
    const component = editRole();
    component.changePermissions({ ids: ['update'], checked: true });
    capabilities.canAtScope.and.returnValue(false);
    component.saveRole();
    expect(api.updateRole).not.toHaveBeenCalled();
    expect(api.assignRolePermission).not.toHaveBeenCalled();
    expect(component.error()).toContain('do not have permission');
  });

  it('still displays existing role permissions when the viewer cannot read the full catalog', () => {
    capabilities.canForScope.and.callFake((required) => required.domain === 'roles');
    routeSnapshot.paramMap = convertToParamMap({ id: 'role-1' });
    routeSegments.next([new UrlSegment('roles', {}), new UrlSegment('role-1', {})]);
    fixture.detectChanges();

    expect(api.listPermissions).not.toHaveBeenCalled();
    expect(fixture.componentInstance.role()?.id).toBe('role-1');
    expect(fixture.componentInstance.permissionEntries().map((entry) => entry.id)).toEqual(['read']);
    expect(fixture.componentInstance.permissionCatalogNotice()).toContain('cannot view the full permission catalog');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[role="switch"]');
    expect(button.disabled).toBeTrue();
    expect(button.getAttribute('aria-checked')).toBe('true');
  });

  it('reports a catalog failure while retaining the real assigned role permissions', () => {
    api.listPermissions.and.returnValue(throwError(() => new Error('Catalog unavailable')));
    routeSnapshot.paramMap = convertToParamMap({ id: 'role-1' });
    routeSegments.next([new UrlSegment('roles', {}), new UrlSegment('role-1', {})]);
    fixture.detectChanges();

    expect(fixture.componentInstance.permissionCatalogNotice()).toContain('could not be loaded');
    expect(fixture.componentInstance.role()?.id).toBe('role-1');
    expect(fixture.componentInstance.permissionEntries().map((entry) => entry.id)).toEqual(['read']);
  });
});
