import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, WritableSignal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { WorkforceApiService, WorkforceStaff } from './workforce-api.service';
import { WorkforceComponent } from './workforce.component';

describe('WorkforceComponent', () => {
  const member: WorkforceStaff = {
    id: 'staff-1',
    userId: 'user-1',
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    primaryOutletId: 'outlet-1',
    employeeNumber: 'EMP-000001',
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: null,
    phone: null,
    email: null,
    joiningDate: '2026-01-01',
    employmentType: 'FULL_TIME',
    employmentStatus: 'ACTIVE',
    departmentId: null,
    jobTitleId: null,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  let fixture: ComponentFixture<WorkforceComponent>;
  let api: jasmine.SpyObj<WorkforceApiService>;
  let context: WritableSignal<{
    organizationId: string;
    workspaceId: string;
    restaurantId: string;
    outletId: string | null;
  }>;
  let sessionChanges: Subject<'authenticated' | 'loggedOut'>;
  let loadForScope: jasmine.Spy;
  let canForScope: jasmine.Spy;

  beforeEach(async () => {
    api = jasmine.createSpyObj<WorkforceApiService>('WorkforceApiService', [
      'listStaff', 'getStaff', 'createStaff', 'updateStaff', 'deactivateStaff',
      'reactivateStaff', 'listCatalog', 'listOutletAssignments', 'addOutletAssignment',
      'updateOutletAssignment', 'removeOutletAssignment', 'listEligibleUsers',
    ]);
    api.listStaff.and.returnValue(of({
      data: [member],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    }));
    api.listCatalog.and.returnValue(of({ data: [] }));
    api.getStaff.and.returnValue(of({ data: member }));
    api.listOutletAssignments.and.returnValue(of({ data: [] }));
    api.listEligibleUsers.and.returnValue(of({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } }));
    api.updateOutletAssignment.and.returnValue(of({ data: {
      id: 'assignment-2',
      staffProfileId: member.id,
      restaurantId: member.restaurantId,
      outletId: 'outlet-2',
      isPrimary: false,
      startDate: '2026-01-01',
      endDate: '2026-02-01',
      status: 'ACTIVE',
    } }));
    api.removeOutletAssignment.and.returnValue(of({ data: {
      id: 'assignment-2',
      staffProfileId: member.id,
      restaurantId: member.restaurantId,
      outletId: 'outlet-2',
      isPrimary: false,
      startDate: '2026-01-01',
      endDate: null,
      status: 'INACTIVE',
    } }));
    sessionChanges = new Subject<'authenticated' | 'loggedOut'>();
    context = signal({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    });
    const outlets = signal([{ id: 'outlet-1', restaurantId: 'restaurant-1', name: 'Main', status: 'ACTIVE' }]);
    const capabilities = {
      canForScope: jasmine.createSpy('canForScope').and.returnValue(true),
      loadForScope: jasmine.createSpy('loadForScope').and.returnValue(of(true)),
      hasErrorForScope: () => false,
      refreshForScope: () => of(true),
    };
    canForScope = capabilities.canForScope;
    loadForScope = capabilities.loadForScope;
    const route = {
      snapshot: { routeConfig: { path: 'workforce' }, paramMap: convertToParamMap({}) },
      paramMap: of(convertToParamMap({})),
    };
    await TestBed.configureTestingModule({
      imports: [WorkforceComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: WorkforceApiService, useValue: api },
        { provide: TenantContextService, useValue: { context, outlets, restaurantId: () => context().restaurantId, outletId: () => context().outletId } },
        { provide: AuthService, useValue: { sessionChanges$: sessionChanges } },
        { provide: CapabilityService, useValue: capabilities },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(WorkforceComponent);
    fixture.detectChanges();
  });

  it('loads staff with the selected outlet and displays canonical records', () => {
    expect(api.listStaff).toHaveBeenCalledWith(jasmine.objectContaining({
      page: 1,
      pageSize: 20,
      outletId: 'outlet-1',
    }));
    expect(fixture.nativeElement.textContent).toContain('Ada Lovelace');
    expect(fixture.nativeElement.textContent).toContain('EMP-000001');
  });

  it('waits for restaurant capabilities before requesting staff after a scope transition', () => {
    fixture.destroy();
    api.listStaff.calls.reset();
    const pendingCapabilities = new Subject<boolean>();
    loadForScope.and.returnValue(pendingCapabilities);

    fixture = TestBed.createComponent(WorkforceComponent);
    fixture.detectChanges();

    expect(api.listStaff).not.toHaveBeenCalled();
    expect(fixture.componentInstance.listState()).toBe('loading');
    expect(fixture.nativeElement.textContent).toContain('Loading staff');

    pendingCapabilities.next(true);
    fixture.detectChanges();

    expect(api.listStaff).toHaveBeenCalledTimes(1);
  });

  it('ignores a response from the previous context after the scope changes', () => {
    const oldResponse = new Subject<{
      data: WorkforceStaff[];
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
    }>();
    const capabilityRefresh = new Subject<boolean>();
    let firstRefresh = true;
    loadForScope.and.callFake(() => {
      if (firstRefresh) {
        firstRefresh = false;
        return capabilityRefresh;
      }
      return of(true);
    });
    api.listStaff.and.returnValues(oldResponse, of({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    }));
    context.set({ ...context(), outletId: 'outlet-2' });
    fixture.detectChanges();
    expect(api.listStaff).toHaveBeenCalledTimes(1);
    capabilityRefresh.next(true);
    fixture.detectChanges();
    context.set({ ...context(), outletId: 'outlet-3' });
    fixture.detectChanges();
    expect(api.listStaff).toHaveBeenCalledTimes(3);
    expect(fixture.componentInstance.staff()).toEqual([]);
    oldResponse.next({
      data: [member],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    expect(fixture.componentInstance.staff()).toEqual([]);
  });

  it('shows forbidden and clears staff when refreshed capabilities revoke access', () => {
    api.listStaff.calls.reset();
    canForScope.and.returnValue(false);
    context.set({ ...context(), outletId: 'outlet-2' });
    fixture.detectChanges();
    expect(fixture.componentInstance.listState()).toBe('forbidden');
    expect(fixture.componentInstance.staff()).toEqual([]);
    expect(api.listStaff).not.toHaveBeenCalled();
  });

  it('does not send duplicate create mutations while one is pending', () => {
    const pending = new Subject<{ data: WorkforceStaff }>();
    api.createStaff.and.returnValue(pending);
    fixture.componentInstance.mode.set('create');
    fixture.componentInstance.form.patchValue({
      userId: '22222222-2222-4222-8222-222222222222',
      primaryOutletId: 'outlet-1',
      firstName: 'Grace',
      lastName: 'Hopper',
      joiningDate: '2026-01-01',
      employmentType: 'FULL_TIME',
    });
    fixture.componentInstance.submit();
    fixture.componentInstance.submit();
    expect(api.createStaff).toHaveBeenCalledTimes(1);
    pending.complete();
  });

  it('updates only secondary outlet assignments and reloads canonical assignments', () => {
    const secondary = {
      id: 'assignment-2',
      staffProfileId: member.id,
      restaurantId: member.restaurantId,
      outletId: 'outlet-2',
      isPrimary: false,
      startDate: '2026-01-01',
      endDate: null,
      status: 'ACTIVE' as const,
    };
    fixture.componentInstance.selectedStaff.set(member);
    fixture.componentInstance.updateOutletAssignment(secondary, { endDate: '2026-02-01' });
    expect(api.updateOutletAssignment).toHaveBeenCalledWith(member.id, secondary.id, { endDate: '2026-02-01' });
    expect(api.listOutletAssignments).toHaveBeenCalledWith(member.id);

    fixture.componentInstance.updateOutletAssignment({ ...secondary, isPrimary: true }, { status: 'INACTIVE' });
    expect(api.updateOutletAssignment).toHaveBeenCalledTimes(1);
  });

  it('does not remove a primary outlet assignment and reloads after secondary removal', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    const primary = {
      id: 'assignment-1',
      staffProfileId: member.id,
      restaurantId: member.restaurantId,
      outletId: 'outlet-1',
      isPrimary: true,
      startDate: '2026-01-01',
      endDate: null,
      status: 'ACTIVE' as const,
    };
    const secondary = { ...primary, id: 'assignment-2', outletId: 'outlet-2', isPrimary: false };
    fixture.componentInstance.selectedStaff.set(member);
    fixture.componentInstance.removeOutletAssignment(primary);
    expect(api.removeOutletAssignment).not.toHaveBeenCalled();
    fixture.componentInstance.removeOutletAssignment(secondary);
    expect(api.removeOutletAssignment).toHaveBeenCalledWith(member.id, secondary.id);
    expect(api.listOutletAssignments).toHaveBeenCalledWith(member.id);
  });

  it('clears staff records on logout', () => {
    sessionChanges.next('loggedOut');
    fixture.detectChanges();
    expect(fixture.componentInstance.staff()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('Ada Lovelace');
  });
});
