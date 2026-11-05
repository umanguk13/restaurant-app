import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import {
  EmploymentStatus,
  EmploymentType,
  WorkforceApiService,
  WorkforceCatalogItem,
  WorkforceEligibleUser,
  WorkforceOutletAssignment,
  WorkforceOutletAssignmentUpdate,
  WorkforceStaff,
} from './workforce-api.service';

type WorkforceMode = 'list' | 'detail' | 'create' | 'edit';
type RequestState = 'idle' | 'loading' | 'ready' | 'error' | 'forbidden' | 'not-found';

const employmentTypes: EmploymentType[] = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERN', 'CASUAL'];
const employmentStatuses: EmploymentStatus[] = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED'];

@Component({
  selector: 'app-workforce',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './workforce.component.html',
  styleUrl: './workforce.component.scss',
})
export class WorkforceComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(WorkforceApiService);
  private readonly capabilities = inject(CapabilityService);
  private readonly auth = inject(AuthService);
  readonly tenant = inject(TenantContextService);
  private contextTrackingEnabled = false;
  private contextSnapshot = '';
  private readonly contextEffect = effect(() => {
    const snapshot = JSON.stringify(this.tenant.context());
    if (!this.contextTrackingEnabled) {
      this.contextSnapshot = snapshot;
      return;
    }
    if (snapshot === this.contextSnapshot) return;
    this.contextSnapshot = snapshot;
    this.reloadForContext();
  });
  private readonly searchChanges = new Subject<string>();
  private generation = 0;
  private listGeneration = 0;

  readonly mode = signal<WorkforceMode>('list');
  readonly staffId = signal<string | null>(null);
  readonly staff = signal<WorkforceStaff[]>([]);
  readonly selectedStaff = signal<WorkforceStaff | null>(null);
  readonly assignments = signal<WorkforceOutletAssignment[]>([]);
  readonly eligibleUsers = signal<WorkforceEligibleUser[]>([]);
  readonly departments = signal<WorkforceCatalogItem[]>([]);
  readonly jobTitles = signal<WorkforceCatalogItem[]>([]);
  readonly pagination = signal({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  readonly searchTerm = signal('');
  readonly statusFilter = signal<EmploymentStatus | ''>('');
  readonly typeFilter = signal<EmploymentType | ''>('');
  readonly departmentFilter = signal('');
  readonly jobTitleFilter = signal('');
  readonly listState = signal<RequestState>('idle');
  readonly profileState = signal<RequestState>('idle');
  readonly assignmentsState = signal<RequestState>('idle');
  readonly pageError = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  readonly formBusy = signal(false);
  readonly assignmentsBusy = signal(false);
  readonly assignmentBusyId = signal<string | null>(null);
  readonly userLookupState = signal<RequestState>('idle');
  readonly assignmentError = signal<string | null>(null);
  readonly title = computed(() => ({
    list: 'Workforce & Staff',
    detail: 'Staff profile',
    create: 'Add staff member',
    edit: 'Edit staff member',
  })[this.mode()]);
  readonly canCreate = computed(() => this.can('workforce-staff', 'CREATE'));
  readonly canUpdate = computed(() => this.can('workforce-staff', 'UPDATE'));
  readonly canDeactivate = computed(() => this.can('workforce-staff', 'DEACTIVATE'));
  readonly canReadAssignments = computed(() => this.can('workforce-outlet-assignments', 'READ'));
  readonly canCreateAssignments = computed(() => this.can('workforce-outlet-assignments', 'CREATE'));
  readonly canUpdateAssignments = computed(() => this.can('workforce-outlet-assignments', 'UPDATE'));
  readonly canDeleteAssignments = computed(() => this.can('workforce-outlet-assignments', 'DELETE'));
  readonly activeOutlets = computed(() => this.tenant.outlets().filter((outlet) => outlet.status === 'ACTIVE'));
  readonly form = this.fb.nonNullable.group({
    userId: ['', [Validators.required, Validators.pattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)]],
    primaryOutletId: ['', Validators.required],
    firstName: ['', [Validators.required, Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.maxLength(100)]],
    displayName: ['', Validators.maxLength(200)],
    phone: ['', Validators.maxLength(50)],
    email: ['', [Validators.email, Validators.maxLength(255)]],
    joiningDate: ['', Validators.required],
    employmentType: ['FULL_TIME' as EmploymentType, Validators.required],
    employmentStatus: ['ACTIVE' as EmploymentStatus, Validators.required],
    departmentId: [''],
    jobTitleId: [''],
    notes: ['', Validators.maxLength(2000)],
  });
  readonly assignmentForm = this.fb.nonNullable.group({
    outletId: ['', Validators.required],
    startDate: ['', Validators.required],
  });

  ngOnInit(): void {
    this.contextSnapshot = JSON.stringify(this.tenant.context());
    this.contextTrackingEnabled = true;
    this.searchChanges.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((term) => {
      this.searchTerm.set(term);
      if (this.mode() === 'list') this.loadStaff(1);
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.staffId.set(params.get('id'));
      this.updateMode();
      this.prepareRoute();
    });

    this.auth.sessionChanges$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((change) => {
      if (change === 'loggedOut') {
        this.generation += 1;
        this.clearWorkspace();
      }
    });
  }

  onSearchChange(value: string): void { this.searchChanges.next(value); }

  onStatusChange(value: string): void {
    this.statusFilter.set(value as EmploymentStatus | '');
    this.loadStaff(1);
  }

  onTypeChange(value: string): void {
    this.typeFilter.set(value as EmploymentType | '');
    this.loadStaff(1);
  }

  onDepartmentChange(value: string): void {
    this.departmentFilter.set(value);
    this.loadStaff(1);
  }

  onJobTitleChange(value: string): void {
    this.jobTitleFilter.set(value);
    this.loadStaff(1);
  }

  changePage(page: number): void {
    if (page >= 1 && page <= this.pagination().totalPages) this.loadStaff(page);
  }

  openCreate(): void {
    if (!this.canCreate()) return;
    void this.router.navigateByUrl('/workforce/new');
  }

  openDetail(member: WorkforceStaff): void {
    void this.router.navigateByUrl(`/workforce/${encodeURIComponent(member.id)}`);
  }

  openEdit(member: WorkforceStaff): void {
    if (this.canUpdate()) void this.router.navigateByUrl(`/workforce/${encodeURIComponent(member.id)}/edit`);
  }

  back(): void { void this.router.navigateByUrl('/workforce'); }

  submit(): void {
    if (this.form.invalid || this.formBusy()) {
      this.form.markAllAsTouched();
      return;
    }
    const mode = this.mode();
    const id = this.staffId();
    if (mode === 'create' && !this.canCreate()) return;
    if (mode === 'edit' && (!this.canUpdate() || !id)) return;
    if (mode !== 'create' && mode !== 'edit') return;

    const generation = this.generation;
    this.formBusy.set(true);
    this.formError.set(null);
    const value = this.form.getRawValue();
    const request = mode === 'create'
      ? this.api.createStaff({
        userId: value.userId.trim(),
        primaryOutletId: value.primaryOutletId,
        firstName: value.firstName.trim(),
        lastName: value.lastName.trim(),
        displayName: value.displayName.trim() || null,
        phone: value.phone.trim() || null,
        email: value.email.trim() || null,
        joiningDate: value.joiningDate,
        employmentType: value.employmentType,
        departmentId: value.departmentId || null,
        jobTitleId: value.jobTitleId || null,
        notes: value.notes.trim() || null,
      })
      : this.api.updateStaff(id!, {
        firstName: value.firstName.trim(),
        lastName: value.lastName.trim(),
        displayName: value.displayName.trim() || null,
        phone: value.phone.trim() || null,
        email: value.email.trim() || null,
        employmentType: value.employmentType,
        employmentStatus: value.employmentStatus,
        departmentId: value.departmentId || null,
        jobTitleId: value.jobTitleId || null,
        notes: value.notes.trim() || null,
      });

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        this.formBusy.set(false);
        this.staffId.set(response.data.id);
        void this.router.navigateByUrl(`/workforce/${encodeURIComponent(response.data.id)}`);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.formBusy.set(false);
        this.formError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  changeStatus(): void {
    const member = this.selectedStaff();
    if (!member || this.formBusy() || !this.canDeactivate()) return;
    const deactivating = member.employmentStatus === 'ACTIVE';
    if (!deactivating && member.employmentStatus !== 'INACTIVE') return;
    const action = deactivating ? 'deactivate' : 'reactivate';
    if (!window.confirm(`${action === 'deactivate' ? 'Deactivate' : 'Reactivate'} ${this.staffName(member)}?`)) return;
    const generation = this.generation;
    this.formBusy.set(true);
    this.pageError.set(null);
    const request = deactivating ? this.api.deactivateStaff(member.id) : this.api.reactivateStaff(member.id);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (generation !== this.generation) return;
        this.formBusy.set(false);
        this.loadProfile(member.id, generation);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.formBusy.set(false);
        this.pageError.set(this.errorMessage(error));
        if (normalizeApiError(error).status === 403) this.profileState.set('forbidden');
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  addOutletAssignment(): void {
    const member = this.selectedStaff();
    if (!member || this.assignmentForm.invalid || this.assignmentsBusy() || !this.canCreateAssignments()) {
      this.assignmentForm.markAllAsTouched();
      return;
    }
    const generation = this.generation;
    const value = this.assignmentForm.getRawValue();
    this.assignmentsBusy.set(true);
    this.assignmentError.set(null);
    this.api.addOutletAssignment(member.id, { outletId: value.outletId, startDate: value.startDate }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        if (generation !== this.generation) return;
        this.assignmentsBusy.set(false);
        this.assignmentForm.reset();
        this.loadAssignments(member.id, generation);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.assignmentsBusy.set(false);
        this.assignmentError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  updateOutletAssignment(assignment: WorkforceOutletAssignment, update: WorkforceOutletAssignmentUpdate): void {
    const member = this.selectedStaff();
    if (!member || assignment.isPrimary || !this.canUpdateAssignments() || this.assignmentBusyId()) return;
    const generation = this.generation;
    this.assignmentBusyId.set(assignment.id);
    this.assignmentError.set(null);
    this.api.updateOutletAssignment(member.id, assignment.id, update).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        if (generation !== this.generation) return;
        this.assignmentBusyId.set(null);
        this.loadAssignments(member.id, generation);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.assignmentBusyId.set(null);
        this.assignmentError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  removeOutletAssignment(assignment: WorkforceOutletAssignment): void {
    const member = this.selectedStaff();
    if (!member || assignment.isPrimary || assignment.status !== 'ACTIVE' ||
        !this.canDeleteAssignments() || this.assignmentBusyId()) return;
    if (!window.confirm(`Remove ${this.outletName(assignment.outletId)} from ${this.staffName(member)}?`)) return;
    const generation = this.generation;
    this.assignmentBusyId.set(assignment.id);
    this.assignmentError.set(null);
    this.api.removeOutletAssignment(member.id, assignment.id).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        if (generation !== this.generation) return;
        this.assignmentBusyId.set(null);
        this.loadAssignments(member.id, generation);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.assignmentBusyId.set(null);
        this.assignmentError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  staffName(member: WorkforceStaff): string {
    return member.displayName || [member.firstName, member.lastName].filter(Boolean).join(' ');
  }

  outletName(id: string | null): string {
    if (!id) return '—';
    return this.tenant.outlets().find((outlet) => outlet.id === id)?.name ?? 'Assigned outlet';
  }

  catalogName(kind: 'department' | 'job-title', id: string | null): string {
    if (!id) return '—';
    const source = kind === 'department' ? this.departments() : this.jobTitles();
    return source.find((item) => item.id === id)?.name ?? 'Unavailable';
  }

  private updateMode(): void {
    const path = this.route.snapshot.routeConfig?.path ?? '';
    this.mode.set(path.endsWith('/new') ? 'create' : path.endsWith('/edit') ? 'edit' : this.staffId() ? 'detail' : 'list');
  }

  private prepareRoute(): void {
    const restaurantId = this.tenant.restaurantId();
    if (!restaurantId) {
      this.clearWorkspace();
      return;
    }
    if (this.mode() === 'list') this.listState.set('loading');
    else this.profileState.set('loading');
    const generation = this.generation;
    this.capabilities.loadForScope('RESTAURANT', restaurantId).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((authorized) => {
      if (generation !== this.generation || restaurantId !== this.tenant.restaurantId()) return;
      if (!authorized) {
        this.showCapabilityFailure(restaurantId);
        return;
      }
      this.prepareAuthorizedRoute();
    });
  }

  private prepareAuthorizedRoute(): void {
    if ((this.mode() === 'list' || this.mode() === 'detail' || this.mode() === 'edit') &&
        !this.can('workforce-staff', 'READ')) {
      this.staff.set([]);
      this.selectedStaff.set(null);
      if (this.mode() === 'list') this.listState.set('forbidden');
      else this.profileState.set('forbidden');
      return;
    }
    if ((this.mode() === 'create' && !this.canCreate()) ||
        (this.mode() === 'edit' && !this.canUpdate())) {
      this.selectedStaff.set(null);
      this.profileState.set('forbidden');
      return;
    }
    this.loadCatalogs();
    this.loadEligibleUsers();
    if (this.mode() === 'list') {
      this.loadStaff(1);
      return;
    }
    if (this.mode() === 'create') {
      this.selectedStaff.set(null);
      this.profileState.set('ready');
      const outletId = this.tenant.outletId() ?? this.activeOutlets()[0]?.id ?? '';
      this.form.reset({
        userId: '',
        primaryOutletId: outletId,
        firstName: '',
        lastName: '',
        displayName: '',
        phone: '',
        email: '',
        joiningDate: new Date().toISOString().slice(0, 10),
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        departmentId: '',
        jobTitleId: '',
        notes: '',
      });
      return;
    }
    const id = this.staffId();
    if (id) this.loadProfile(id, this.generation);
  }

  private loadStaff(page: number): void {
    const restaurantId = this.tenant.restaurantId();
    if (!restaurantId) {
      this.staff.set([]);
      this.listState.set('idle');
      return;
    }
    if (!this.can('workforce-staff', 'READ')) {
      this.staff.set([]);
      this.listState.set('forbidden');
      return;
    }
    const generation = ++this.listGeneration;
    this.listState.set('loading');
    this.pageError.set(null);
    this.api.listStaff({
      page,
      pageSize: this.pagination().pageSize,
      search: this.searchTerm().trim() || undefined,
      outletId: this.tenant.outletId() ?? undefined,
      employmentStatus: this.statusFilter() || undefined,
      employmentType: this.typeFilter() || undefined,
      departmentId: this.departmentFilter() || undefined,
      jobTitleId: this.jobTitleFilter() || undefined,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.listGeneration) return;
        this.staff.set(response.data);
        this.pagination.set(response.pagination);
        this.listState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.listGeneration) return;
        this.staff.set([]);
        this.listState.set(this.errorState(error));
        this.pageError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  private loadProfile(id: string, generation: number): void {
    if (!this.can('workforce-staff', 'READ')) {
      this.profileState.set('forbidden');
      return;
    }
    this.profileState.set('loading');
    this.pageError.set(null);
    this.api.getStaff(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        this.selectedStaff.set(response.data);
        this.profileState.set('ready');
        if (this.mode() === 'edit') this.patchForm(response.data);
        if (this.canReadAssignments()) this.loadAssignments(id, generation);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.selectedStaff.set(null);
        this.profileState.set(this.errorState(error));
        this.pageError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  private loadAssignments(id: string, generation: number): void {
    this.assignmentsState.set('loading');
    this.api.listOutletAssignments(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        this.assignments.set(response.data);
        this.assignmentsState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.assignments.set([]);
        this.assignmentsState.set(this.errorState(error));
        this.assignmentError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  private patchForm(member: WorkforceStaff): void {
    this.form.patchValue({
      userId: member.userId,
      primaryOutletId: member.primaryOutletId ?? '',
      firstName: member.firstName,
      lastName: member.lastName,
      displayName: member.displayName ?? '',
      phone: member.phone ?? '',
      email: member.email ?? '',
      joiningDate: member.joiningDate,
      employmentType: member.employmentType,
      employmentStatus: member.employmentStatus,
      departmentId: member.departmentId ?? '',
      jobTitleId: member.jobTitleId ?? '',
      notes: member.notes ?? '',
    });
  }

  private loadCatalogs(): void {
    if (!this.tenant.restaurantId()) return;
    this.api.listCatalog('departments').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => this.departments.set(response.data.filter((item) => item.status === 'ACTIVE')),
      error: (error: unknown) => {
        if (normalizeApiError(error).status !== 403) this.pageError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
    this.api.listCatalog('job-titles').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => this.jobTitles.set(response.data.filter((item) => item.status === 'ACTIVE')),
      error: (error: unknown) => {
        if (normalizeApiError(error).status !== 403) this.pageError.set(this.errorMessage(error));
        this.refreshCapabilitiesIfForbidden(error);
      },
    });
  }

  private clearWorkspace(): void {
    this.listGeneration += 1;
    this.searchTerm.set('');
    this.statusFilter.set('');
    this.typeFilter.set('');
    this.departmentFilter.set('');
    this.jobTitleFilter.set('');
    this.staff.set([]);
    this.selectedStaff.set(null);
    this.assignments.set([]);
    this.eligibleUsers.set([]);
    this.departments.set([]);
    this.jobTitles.set([]);
    this.pagination.set({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
    this.listState.set('idle');
    this.profileState.set('idle');
    this.assignmentsState.set('idle');
    this.pageError.set(null);
    this.formError.set(null);
    this.assignmentError.set(null);
    this.formBusy.set(false);
    this.assignmentsBusy.set(false);
    this.assignmentBusyId.set(null);
    this.userLookupState.set('idle');
    this.form.reset();
    this.assignmentForm.reset();
  }

  private loadEligibleUsers(): void {
    const organizationId = this.tenant.context().organizationId;
    if (!organizationId) return;
    this.capabilities.loadForScope('ORGANIZATION', organizationId).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((loaded) => {
      if (!loaded || organizationId !== this.tenant.context().organizationId ||
          !this.capabilities.canForScope(
            { domain: 'users', action: 'READ', scope: 'ORGANIZATION' },
            organizationId,
          )) {
        this.userLookupState.set('forbidden');
        return;
      }
      this.userLookupState.set('loading');
      this.api.listEligibleUsers().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (response) => {
          if (organizationId !== this.tenant.context().organizationId) return;
          this.eligibleUsers.set(response.data.filter((user) =>
            user.organizationId === organizationId && user.status === 'ACTIVE',
          ));
          this.userLookupState.set('ready');
        },
        error: (error: unknown) => {
          if (organizationId !== this.tenant.context().organizationId) return;
          this.userLookupState.set(this.errorState(error));
          if (normalizeApiError(error).status !== 403) this.pageError.set(this.errorMessage(error));
        },
      });
    });
  }

  private reloadForContext(): void {
    this.clearWorkspace();
    const generation = ++this.generation;
    const restaurantId = this.tenant.restaurantId();
    if (!restaurantId) return;
    this.capabilities.loadForScope('RESTAURANT', restaurantId).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((authorized) => {
      if (generation !== this.generation || restaurantId !== this.tenant.restaurantId()) return;
      if (!authorized) {
        this.showCapabilityFailure(restaurantId);
        return;
      }
      this.prepareAuthorizedRoute();
    });
  }

  private showCapabilityFailure(restaurantId: string): void {
    const state = this.capabilities.hasErrorForScope('RESTAURANT', restaurantId)
      ? 'error'
      : 'forbidden';
    if (this.mode() === 'list') this.listState.set(state);
    else this.profileState.set(state);
    if (state === 'error') {
      this.pageError.set('Unable to verify Workforce access. Please try again.');
    }
  }

  private can(domain: string, action: string): boolean {
    const restaurantId = this.tenant.restaurantId();
    return Boolean(restaurantId && this.capabilities.canForScope(
      { domain, action, scope: 'RESTAURANT' },
      restaurantId,
    ));
  }

  private errorState(error: unknown): RequestState {
    const status = normalizeApiError(error).status;
    return status === 403 ? 'forbidden' : status === 404 ? 'not-found' : 'error';
  }

  private errorMessage(error: unknown): string { return normalizeApiError(error).userMessage; }

  private refreshCapabilitiesIfForbidden(error: unknown): void {
    if (normalizeApiError(error).status === 403) {
      const restaurantId = this.tenant.restaurantId();
      if (restaurantId) this.capabilities.refreshForScope('RESTAURANT', restaurantId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
  }
}
