import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { defer, filter, forkJoin } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextOptionsService } from '../../core/services/tenant-context-options.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService, AccessUser } from '../access/access-api.service';
import {
  AdministrationListQuery,
  AdministrationStatus,
  OutletCreateInput,
  OutletInput,
  OutletRecord,
  RestaurantCreateInput,
  RestaurantInput,
  RestaurantRecord,
  RestaurantOutletAdminApiService,
} from './restaurant-outlet-admin-api.service';

type ViewMode = 'list' | 'new' | 'detail' | 'edit';
type AdminKind = 'restaurant' | 'outlet';

interface PaginationState {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

const emptyPagination = (): PaginationState => ({ page: 1, pageSize: 20, total: 0, totalPages: 1 });

const emptyRestaurant = (): RestaurantCreateInput => ({
  workspaceId: '',
  name: '',
  code: '',
  legalName: '',
  timezone: '',
  currency: '',
  locale: '',
});

const emptyOutlet = (restaurantId = ''): OutletCreateInput => ({
  restaurantId,
  name: '',
  code: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  country: '',
  postalCode: '',
  phone: '',
  email: '',
  timezone: '',
  currency: '',
});

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss',
})
export class AdminComponent {
  private readonly api = inject(RestaurantOutletAdminApiService);
  private readonly accessApi = inject(AccessApiService);
  readonly tenant = inject(TenantContextService);
  readonly capabilities = inject(CapabilityService);
  private readonly contextOptions = inject(TenantContextOptionsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private requestGeneration = 0;

  readonly kind = signal<AdminKind>('restaurant');
  readonly viewMode = signal<ViewMode>('list');
  readonly restaurants = signal<RestaurantRecord[]>([]);
  readonly outlets = signal<OutletRecord[]>([]);
  readonly restaurantRecord = signal<RestaurantRecord | null>(null);
  readonly outletRecord = signal<OutletRecord | null>(null);
  readonly restaurantDraft = signal<RestaurantCreateInput>(emptyRestaurant());
  readonly outletDraft = signal<OutletCreateInput>(emptyOutlet());
  readonly detailOutlets = signal<OutletRecord[]>([]);
  readonly detailOutletsLoading = signal(false);
  readonly detailOutletsError = signal<string | null>(null);
  readonly detailUsers = signal<AccessUser[]>([]);
  readonly detailUsersLoading = signal(false);
  readonly detailUsersError = signal<string | null>(null);
  readonly pagination = signal<PaginationState>(emptyPagination());
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly creationPermissionError = signal<string | null>(null);
  readonly creationPermissionsReady = signal(false);
  readonly success = signal<string | null>(null);
  readonly page = signal(1);
  readonly statusOptions: AdministrationStatus[] = ['ACTIVE', 'INACTIVE'];
  readonly organizationName = computed(() => this.tenant.organization()?.name ?? 'Authorized organization');
  readonly workspaceId = this.tenant.workspaceId;
  readonly restaurantId = this.tenant.restaurantId;
  readonly selectedRestaurantName = computed(() =>
    this.tenant.restaurants().find((item) => item.id === this.restaurantId())?.name ?? this.restaurantId(),
  );

  workspaceName(workspaceId: string): string {
    return this.tenant.workspaces().find((workspace) => workspace.id === workspaceId)?.name ?? workspaceId;
  }
  readonly creatableWorkspaces = computed(() => {
    if (!this.creationPermissionsReady()) return [];
    const context = this.tenant.context();
    if (!context.organizationId) return [];
    const required = { domain: 'restaurants', action: 'CREATE', scope: 'WORKSPACE' } as const;
    const organizationAccess = this.capabilities.canAtScope(required, 'ORGANIZATION', context.organizationId);
    return this.tenant.workspaces().filter((workspace) =>
      workspace.organizationId === context.organizationId && workspace.status === 'ACTIVE' &&
      (organizationAccess || (workspace.id === context.workspaceId &&
        this.capabilities.canForScope(required, workspace.id))));
  });
  readonly canCreateRestaurant = computed(() => this.creatableWorkspaces().length > 0);
  readonly canSubmitRestaurantCreation = computed(() =>
    this.creatableWorkspaces().some((workspace) => workspace.id === this.restaurantDraft().workspaceId));
  readonly canCreateOutlet = computed(() => Boolean(this.restaurantId()) &&
    this.capabilities.can({ domain: 'outlets', action: 'CREATE', scope: 'RESTAURANT' }));
  readonly canReadRestaurantOutlets = computed(() =>
    this.capabilities.can({ domain: 'outlets', action: 'READ', scope: 'RESTAURANT' }));
  readonly canReadRestaurantUsers = computed(() =>
    this.capabilities.can({ domain: 'users', action: 'READ', scope: 'ORGANIZATION' }));
  readonly isViewedRestaurantSelected = computed(() =>
    Boolean(this.restaurantRecord()) && this.restaurantRecord()!.id === this.restaurantId());
  readonly canCreateOutletInViewedRestaurant = computed(() =>
    this.isViewedRestaurantSelected() && this.canCreateOutlet());

  constructor() {
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.syncRoute());
    this.tenant.contextChanged$.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.capabilities.loadForCurrentContext().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
        this.loadRestaurantCreationCapabilities();
        this.loadCurrentView();
      });
    this.capabilities.loadForCurrentContext().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadRestaurantCreationCapabilities();
    this.syncRoute();
  }

  private loadRestaurantCreationCapabilities(): void {
    this.creationPermissionsReady.set(false);
    this.creationPermissionError.set(null);
    const { organizationId, workspaceId } = this.tenant.context();
    if (!organizationId) {
      this.creationPermissionError.set('An authenticated organization is required to create a restaurant.');
      return;
    }
    const requests = [this.capabilities.loadForScope('ORGANIZATION', organizationId)];
    if (workspaceId) requests.push(this.capabilities.loadForScope('WORKSPACE', workspaceId));
    forkJoin(requests).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((loaded) => {
      const current = this.tenant.context();
      if (current.organizationId !== organizationId || current.workspaceId !== workspaceId) return;
      if (!loaded.every(Boolean)) {
        this.creationPermissionError.set('Restaurant creation permissions could not be verified. Reload the page to try again.');
        return;
      }
      this.creationPermissionsReady.set(true);
    });
  }

  syncRoute(): void {
    const segments = this.router.url.split('?')[0].split('/').filter(Boolean);
    this.kind.set(segments[0] === 'outlets' ? 'outlet' : 'restaurant');
    const mode: ViewMode = segments.includes('new') ? 'new'
      : segments.includes('edit') ? 'edit'
        : segments.length > 1 ? 'detail' : 'list';
    this.viewMode.set(mode);
    this.page.set(1);
    this.error.set(null);
    this.success.set(null);
    this.restaurantRecord.set(null);
    this.outletRecord.set(null);
    this.restaurantDraft.set(emptyRestaurant());
    this.outletDraft.set(emptyOutlet(this.restaurantId() ?? ''));
    this.resetRestaurantChildren();
    this.loadCurrentView(segments[1] && !['new', 'edit'].includes(segments[1]) ? segments[1] : undefined);
  }

  loadCurrentView(id?: string): void {
    const generation = ++this.requestGeneration;
    this.loading.set(true);
    this.error.set(null);
    if (this.kind() === 'restaurant') {
      if (this.viewMode() === 'list') {
        const context = this.tenant.context();
        if (!context.organizationId) {
          this.finishWithError(generation, 'An authenticated organization context is required.');
          return;
        }
        const query: AdministrationListQuery = {
          page: this.page(),
          pageSize: 20,
          sortBy: 'name',
          sortOrder: 'asc',
          organizationId: context.organizationId,
        };
        this.api.listRestaurants(query).subscribe({
          next: (response) => {
            if (generation !== this.requestGeneration) return;
            this.restaurants.set(response.data);
            this.pagination.set(response.pagination);
            this.loading.set(false);
          },
          error: (error: unknown) => this.finishWithError(generation, error),
        });
        return;
      }
      if (this.viewMode() === 'new') {
        this.restaurantDraft.set({ ...emptyRestaurant(), workspaceId: this.workspaceId() ?? '' });
        this.loading.set(false);
        return;
      }
      if (!id) {
        this.finishWithError(generation, 'The restaurant identifier is missing.');
        return;
      }
      this.api.getRestaurant(id).subscribe({
        next: (response) => {
          if (generation !== this.requestGeneration) return;
          const item = response.data;
          const context = this.tenant.context();
          if (!context.organizationId ||
              !this.tenant.workspaces().some((workspace) => workspace.id === item.workspaceId)) {
            this.finishWithError(generation, "You don't have permission to view this restaurant.");
            return;
          }
          this.restaurantRecord.set(item);
          this.restaurantDraft.set({
            workspaceId: item.workspaceId,
            name: item.name,
            code: item.code,
            legalName: item.legalName ?? '',
            status: item.status,
            timezone: item.timezone,
            currency: item.currency,
            locale: item.locale,
          });
          this.loading.set(false);
          if (this.viewMode() === 'detail') this.loadRestaurantChildren(item.id, generation);
        },
        error: (error: unknown) => this.finishWithError(generation, error),
      });
      return;
    }

    const currentRestaurantId = this.restaurantId();
    if (!currentRestaurantId) {
      this.finishWithError(generation, 'Select an authorized restaurant before managing outlets.');
      return;
    }
    if (this.viewMode() === 'list') {
      const query: AdministrationListQuery = {
        page: this.page(),
        pageSize: 20,
        sortBy: 'name',
        sortOrder: 'asc',
        restaurantId: currentRestaurantId,
      };
      this.api.listOutlets(query).subscribe({
        next: (response) => {
          if (generation !== this.requestGeneration) return;
          this.outlets.set(response.data);
          this.pagination.set(response.pagination);
          this.loading.set(false);
        },
        error: (error: unknown) => this.finishWithError(generation, error),
      });
      return;
    }
    if (this.viewMode() === 'new') {
      this.outletDraft.set(emptyOutlet(currentRestaurantId));
      this.loading.set(false);
      return;
    }
    if (!id) {
      this.finishWithError(generation, 'The outlet identifier is missing.');
      return;
    }
    this.api.getOutlet(id).subscribe({
      next: (response) => {
        if (generation !== this.requestGeneration) return;
        const item = response.data;
        if (item.restaurantId !== currentRestaurantId) {
          this.finishWithError(generation, "You don't have permission to view this outlet.");
          return;
        }
        this.outletRecord.set(item);
        this.outletDraft.set({
          restaurantId: item.restaurantId,
          name: item.name,
          code: item.code,
          addressLine1: item.addressLine1,
          addressLine2: item.addressLine2 ?? '',
          city: item.city,
          state: item.state ?? '',
          country: item.country,
          postalCode: item.postalCode ?? '',
          phone: item.phone ?? '',
          email: item.email ?? '',
          status: item.status,
          timezone: item.timezone,
          currency: item.currency,
        });
        this.loading.set(false);
      },
      error: (error: unknown) => this.finishWithError(generation, error),
    });
  }

  saveRestaurant(): void {
    if (this.saving()) return;
    const draft = this.restaurantDraft();
    const isCreate = this.viewMode() === 'new';
    if (isCreate && !this.canSubmitRestaurantCreation()) {
      this.error.set('Choose a workspace where you have permission to create a restaurant.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);
    const request = isCreate
      ? defer(() => this.api.createRestaurant(draft))
      : this.restaurantRecord()
        ? this.api.updateRestaurant(this.restaurantRecord()!.id, this.toRestaurantInput(draft))
        : null;
    if (!request) {
      this.saving.set(false);
      this.error.set('The restaurant record is not loaded.');
      return;
    }
    request.subscribe({
      next: (response) => {
        const id = response.data.id;
        this.success.set(isCreate ? 'Restaurant created.' : 'Restaurant updated.');
        this.saving.set(false);
        this.refreshContextOptions(() => {
          if (isCreate) void this.router.navigateByUrl(`/restaurant/${encodeURIComponent(id)}`);
          else this.loadCurrentView(id);
        });
      },
      error: (error: unknown) => {
        this.error.set(this.errorMessage(error));
        this.saving.set(false);
      },
    });
  }

  saveOutlet(): void {
    if (this.saving()) return;
    const draft = this.outletDraft();
    const isCreate = this.viewMode() === 'new';
    if (isCreate && (!this.restaurantId() || draft.restaurantId !== this.restaurantId())) {
      this.error.set('Select an authorized restaurant before creating an outlet.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);
    const request = isCreate
      ? this.api.createOutlet(draft)
      : this.outletRecord()
        ? this.api.updateOutlet(this.outletRecord()!.id, this.toOutletInput(draft))
        : null;
    if (!request) {
      this.saving.set(false);
      this.error.set('The outlet record is not loaded.');
      return;
    }
    request.subscribe({
      next: (response) => {
        const id = response.data.id;
        this.success.set(isCreate ? 'Outlet created.' : 'Outlet updated.');
        this.saving.set(false);
        this.refreshContextOptions(() => {
          if (isCreate) void this.router.navigateByUrl(`/outlets/${encodeURIComponent(id)}`);
          else this.loadCurrentView(id);
        });
      },
      error: (error: unknown) => {
        this.error.set(this.errorMessage(error));
        this.saving.set(false);
      },
    });
  }

  setRestaurantField<K extends keyof RestaurantCreateInput>(key: K, value: RestaurantCreateInput[K]): void {
    this.restaurantDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  setOutletField<K extends keyof OutletCreateInput>(key: K, value: OutletCreateInput[K]): void {
    this.outletDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  changePage(page: number): void {
    if (page < 1 || page > this.pagination().totalPages || page === this.page()) return;
    this.page.set(page);
    this.loadCurrentView();
  }

  viewRestaurant(id: string): void { void this.router.navigate(['/restaurant', id]); }
  editRestaurant(id: string): void { void this.router.navigate(['/restaurant', id, 'edit']); }
  viewOutlet(id: string): void { void this.router.navigate(['/outlets', id]); }
  editOutlet(id: string): void { void this.router.navigate(['/outlets', id, 'edit']); }
  viewUser(id: string): void { void this.router.navigate(['/users', id]); }

  userDisplayName(user: AccessUser): string {
    return user.displayName || `${user.firstName} ${user.lastName}`.trim();
  }

  private resetRestaurantChildren(): void {
    this.detailOutlets.set([]);
    this.detailOutletsLoading.set(false);
    this.detailOutletsError.set(null);
    this.detailUsers.set([]);
    this.detailUsersLoading.set(false);
    this.detailUsersError.set(null);
  }

  private loadRestaurantChildren(restaurantId: string, generation: number): void {
    this.resetRestaurantChildren();
    this.capabilities.loadForCurrentContext().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (generation !== this.requestGeneration) return;
      if (this.canReadRestaurantOutlets()) {
        this.detailOutletsLoading.set(true);
        this.api.listOutletsForRestaurant(restaurantId, { page: 1, pageSize: 100 }).subscribe({
          next: (response) => {
            if (generation !== this.requestGeneration) return;
            this.detailOutlets.set(response.data);
            this.detailOutletsLoading.set(false);
          },
          error: (error: unknown) => {
            if (generation !== this.requestGeneration) return;
            this.detailOutletsError.set(this.errorMessage(error));
            this.detailOutletsLoading.set(false);
          },
        });
      }
      if (this.canReadRestaurantUsers()) {
        this.detailUsersLoading.set(true);
        this.accessApi.listUsers({ page: 1, pageSize: 100, restaurantId }).subscribe({
          next: (response) => {
            if (generation !== this.requestGeneration) return;
            this.detailUsers.set(response.data);
            this.detailUsersLoading.set(false);
          },
          error: (error: unknown) => {
            if (generation !== this.requestGeneration) return;
            this.detailUsersError.set(this.errorMessage(error));
            this.detailUsersLoading.set(false);
          },
        });
      }
    });
  }

  isReadOnly(): boolean { return this.viewMode() === 'detail'; }

  trackById(_index: number, item: { id: string }): string { return item.id; }

  private refreshContextOptions(continueAfterRefresh: () => void): void {
    this.contextOptions.loadAvailable().subscribe((loaded) => {
      if (!loaded) {
        this.error.set(`Saved successfully, but the authorized location list could not refresh: ${this.tenant.optionsError() ?? 'refresh failed'}`);
        return;
      }
      continueAfterRefresh();
    });
  }

  private finishWithError(generation: number, error: unknown): void {
    if (generation !== this.requestGeneration) return;
    this.error.set(this.errorMessage(error));
    this.loading.set(false);
  }

  private errorMessage(error: unknown): string {
    if (typeof error === 'string') return error;
    return normalizeApiError(error).userMessage;
  }

  private toRestaurantInput(draft: RestaurantCreateInput): RestaurantInput {
    return {
      name: draft.name,
      code: draft.code,
      legalName: draft.legalName || null,
      status: draft.status,
      timezone: draft.timezone,
      currency: draft.currency,
      locale: draft.locale,
    };
  }

  private toOutletInput(draft: OutletCreateInput): OutletInput {
    return {
      name: draft.name,
      code: draft.code,
      addressLine1: draft.addressLine1,
      addressLine2: draft.addressLine2 || null,
      city: draft.city,
      state: draft.state || null,
      country: draft.country,
      postalCode: draft.postalCode || null,
      phone: draft.phone || null,
      email: draft.email || null,
      status: draft.status,
      timezone: draft.timezone,
      currency: draft.currency,
    };
  }
}
