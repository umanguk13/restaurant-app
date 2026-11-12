import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService, AccessPermission, AccessRole, AccessScope, AccessUser, AccountStatus } from './access-api.service';
import { PermissionMatrixComponent, PermissionMatrixEntry } from './permission-matrix.component';

type UserViewMode = 'list' | 'detail' | 'new' | 'edit';

@Component({
  selector: 'app-users-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PermissionMatrixComponent],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
})
export class UsersComponent implements OnInit, OnDestroy {
  private readonly accessApi = inject(AccessApiService);
  private readonly tenant = inject(TenantContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyed = new Subject<void>();
  private readonly searchChanges = new Subject<string>();

  readonly mode = signal<UserViewMode>('list');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly users = signal<AccessUser[]>([]);
  readonly roles = signal<AccessRole[]>([]);
  readonly selectedUser = signal<AccessUser | null>(null);
  readonly permissionCatalog = signal<AccessPermission[]>([]);
  readonly permissionCatalogNotice = signal('');
  readonly permissionCatalogLoading = signal(false);
  readonly effectivePermissionMatrices = computed(() => {
    const scopeRank: Record<AccessScope, number> = { ORGANIZATION: 0, WORKSPACE: 1, RESTAURANT: 2, OUTLET: 3 };
    return (this.selectedUser()?.effectivePermissions ?? []).map((scope) => {
      const available = new Map(this.permissionCatalog().filter((permission) => permission.status === 'ACTIVE')
        .map((permission) => [`${permission.domain}:${permission.action}:${permission.scope}`, permission]));
      for (const capability of scope.capabilities) {
        const key = `${capability.domain}:${capability.action}:${capability.scope}`;
        if (!available.has(key)) available.set(key, {
          ...capability, id: key, name: capability.domain, code: key, description: null, status: 'ACTIVE',
        });
      }
      const entries: PermissionMatrixEntry[] = [...available.values()].map((permission) => ({
        ...permission,
        checked: scope.capabilities.some((capability) => capability.domain === permission.domain &&
          capability.action === permission.action && scopeRank[capability.scope] <= scopeRank[permission.scope]),
        disabled: true,
      }));
      return { ...scope, entries };
    });
  });
  readonly page = signal(1);
  readonly pageSize = 20;
  readonly totalPages = signal(1);
  readonly totalUsers = signal(0);
  readonly search = signal('');
  readonly statusFilter = signal<AccountStatus | ''>('');
  readonly scope = computed(() => this.currentScope());
  readonly isNew = computed(() => this.mode() === 'new');
  readonly isEditable = computed(() => this.mode() === 'new' || this.mode() === 'edit');

  draft = this.emptyDraft();
  password = '';
  roleToAssign = '';
  readonly statusOptions: AccountStatus[] = ['ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE'];

  ngOnInit(): void {
    this.searchChanges.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      takeUntil(this.destroyed),
    ).subscribe((search) => {
      this.page.set(1);
      this.loadUsers(search);
    });

    this.route.url.pipe(takeUntil(this.destroyed)).subscribe((segments) => {
      const paths = segments.map((segment) => segment.path);
      const id = this.route.snapshot.paramMap.get('id');
      const nextMode: UserViewMode = paths.includes('new')
        ? 'new'
        : paths.includes('edit')
          ? 'edit'
          : id
            ? 'detail'
            : 'list';
      this.mode.set(nextMode);
      this.error.set('');
      this.notice.set('');
      if (nextMode === 'new') {
        this.draft = this.emptyDraft();
        this.password = '';
      } else if (id) {
        this.loadUser(id);
        this.loadPermissionCatalog();
      } else {
        this.loadUsers(this.search());
      }
    });

    this.tenant.contextChanged$.pipe(takeUntil(this.destroyed)).subscribe(() => {
      this.selectedUser.set(null);
      this.users.set([]);
      this.loadUsers(this.search());
      const id = this.route.snapshot.paramMap.get('id');
      if (id) this.loadUser(id);
      if (id) this.loadPermissionCatalog();
    });

    this.accessApi.listRoles({ page: 1, pageSize: 100, status: 'ACTIVE' }).pipe(takeUntil(this.destroyed)).subscribe({
      next: (result) => this.roles.set(result.data),
      error: (error: unknown) => this.error.set(normalizeApiError(error).message),
    });
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
  }

  onSearchChange(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  onStatusChange(value: AccountStatus | ''): void {
    this.statusFilter.set(value);
    this.page.set(1);
    this.loadUsers(this.search());
  }

  changePage(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.totalPages()) return;
    this.page.set(nextPage);
    this.loadUsers(this.search());
  }

  openUser(user: AccessUser): void {
    void this.router.navigate(['/users', user.id]);
  }

  loadUsers(search = ''): void {
    this.loading.set(true);
    this.error.set('');
    this.accessApi.listUsers({
      page: this.page(),
      pageSize: this.pageSize,
      search,
      status: this.statusFilter(),
    }).pipe(takeUntil(this.destroyed)).subscribe({
      next: (result) => {
        this.users.set(result.data);
        this.totalUsers.set(result.pagination.total);
        this.totalPages.set(result.pagination.totalPages);
        const selected = this.selectedUser();
        if (selected) this.selectedUser.set(result.data.find((item) => item.id === selected.id) ?? null);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(normalizeApiError(error).message);
        this.loading.set(false);
      },
    });
  }

  saveUser(): void {
    if (this.saving()) return;
    const organizationId = this.tenant.organizationId();
    if (!organizationId) {
      this.error.set('An authenticated organization is required to manage users.');
      return;
    }
    if (!this.draft.firstName.trim() || !this.draft.lastName.trim() || !this.draft.email.trim()) {
      this.error.set('First name, last name, and a valid email address are required.');
      return;
    }
    if (this.isNew() && this.password && this.password.length < 12) {
      this.error.set('Passwords must contain at least 12 characters.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    const request = this.isNew()
      ? this.accessApi.createUser({
        organizationId,
        email: this.draft.email.trim().toLowerCase(),
        firstName: this.draft.firstName.trim(),
        lastName: this.draft.lastName.trim(),
        phone: this.draft.phone.trim() || null,
        ...(this.password ? { password: this.password } : {}),
      })
      : this.accessApi.updateUser(this.draft.id, {
        email: this.draft.email.trim().toLowerCase(),
        firstName: this.draft.firstName.trim(),
        lastName: this.draft.lastName.trim(),
        phone: this.draft.phone.trim() || null,
        status: this.draft.status,
      });

    request.pipe(takeUntil(this.destroyed)).subscribe({
      next: (user) => {
        this.saving.set(false);
        this.password = '';
        this.notice.set(user.status === 'INVITED'
          ? 'User created locally as invited. No invitation email was sent.'
          : 'User saved.');
        this.refreshPermissions();
        void this.router.navigate(['/users', user.id]);
      },
      error: (error: unknown) => {
        this.error.set(normalizeApiError(error).message);
        this.saving.set(false);
      },
    });
  }

  saveStatus(status: AccountStatus): void {
    const user = this.selectedUser();
    if (!user || this.saving() || status === user.status) return;
    if (status !== 'ACTIVE' && !window.confirm(`Change ${user.email} to ${status.toLowerCase()}? Their active sessions will be revoked.`)) return;
    this.saving.set(true);
    this.error.set('');
    this.accessApi.updateUser(user.id, { status }).pipe(takeUntil(this.destroyed)).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.selectedUser.set(updated);
        this.notice.set(`Account status changed to ${updated.status}.`);
        this.refreshPermissions();
        this.loadUsers(this.search());
        this.loadUser(user.id);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(normalizeApiError(error).message);
      },
    });
  }

  assignRole(): void {
    const user = this.selectedUser();
    const role = this.roles().find((item) => item.id === this.roleToAssign);
    const scope = this.scope();
    if (!user || !role || !scope || this.saving()) return;
    const existing = (user.roleAssignments ?? []).some((item) =>
      item.role.id === role.id &&
      item.assignment.scopeType === scope.scopeType &&
      item.assignment.scopeId === scope.scopeId);
    if (existing) {
      this.error.set('This role is already assigned to the user at the selected scope.');
      return;
    }
    if (!window.confirm(`Assign ${role.name} to ${user.email} at ${scope.scopeType.toLowerCase()} scope?`)) return;
    this.saving.set(true);
    this.error.set('');
    this.accessApi.assignUserRole(user.id, role.id, scope).pipe(takeUntil(this.destroyed)).subscribe({
      next: () => {
        this.roleToAssign = '';
        this.notice.set('Role assigned.');
        this.saving.set(false);
        this.refreshPermissions();
        this.loadUser(user.id);
      },
      error: (error: unknown) => {
        this.error.set(normalizeApiError(error).message);
        this.saving.set(false);
      },
    });
  }

  removeRole(assignment: NonNullable<AccessUser['roleAssignments']>[number]): void {
    const user = this.selectedUser();
    if (!user || this.saving()) return;
    if (!window.confirm(`Remove ${assignment.role.name} from ${user.email} at ${assignment.assignment.scopeType.toLowerCase()} scope?`)) return;
    this.saving.set(true);
    this.error.set('');
    this.accessApi.removeUserRole(user.id, assignment.role.id, {
      scopeType: assignment.assignment.scopeType,
      scopeId: assignment.assignment.scopeId,
    }).pipe(takeUntil(this.destroyed)).subscribe({
      next: () => {
        this.notice.set('Role assignment removed.');
        this.saving.set(false);
        this.refreshPermissions();
        this.loadUser(user.id);
      },
      error: (error: unknown) => {
        this.error.set(normalizeApiError(error).message);
        this.saving.set(false);
      },
    });
  }

  getStatusLabel(status: AccountStatus): string {
    return status.toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase());
  }

  assignedRestaurantLabel(user: AccessUser): string {
    const outletRestaurantIds = this.tenant.authorizedOutlets()
      .filter((outlet) => user.roleAssignments?.some((item) =>
        item.assignment.scopeType === 'OUTLET' && item.assignment.scopeId === outlet.id))
      .map((outlet) => outlet.restaurantId);
    const restaurantIds = new Set([
      ...(user.roleAssignments ?? [])
        .filter((item) => item.assignment.scopeType === 'RESTAURANT')
        .map((item) => item.assignment.scopeId),
      ...outletRestaurantIds,
    ]);
    if (restaurantIds.size > 1) return 'Multiple assigned restaurants';
    const restaurantId = [...restaurantIds][0];
    if (restaurantId) {
      return this.tenant.authorizedRestaurants().find((restaurant) => restaurant.id === restaurantId)?.name
        ?? 'Assigned restaurant unavailable in the current authorized context';
    }
    return (user.roleAssignments ?? []).some((item) =>
      item.assignment.scopeType === 'ORGANIZATION' || item.assignment.scopeType === 'WORKSPACE')
      ? 'Broader organization or workspace scope'
      : 'No restaurant assignment';
  }

  private loadUser(id: string): void {
    this.loading.set(true);
    this.error.set('');
    this.accessApi.getUser(id).pipe(takeUntil(this.destroyed)).subscribe({
      next: (user) => {
        this.selectedUser.set(user);
        this.draft = {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone ?? '',
          status: user.status,
        };
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.selectedUser.set(null);
        this.error.set(normalizeApiError(error).message);
        this.loading.set(false);
      },
    });
  }

  private loadPermissionCatalog(): void {
    this.permissionCatalog.set([]);
    this.permissionCatalogNotice.set('');
    const organizationId = this.tenant.organizationId();
    if (!organizationId) {
      this.permissionCatalogNotice.set('The permission catalog requires an authenticated organization. Only server-returned effective permissions are shown.');
      return;
    }
    this.permissionCatalogLoading.set(true);
    this.capabilities.loadForScope('ORGANIZATION', organizationId).pipe(takeUntil(this.destroyed)).subscribe((loaded) => {
      if (!loaded || !this.capabilities.canForScope({ domain: 'permissions', action: 'READ', scope: 'ORGANIZATION' }, organizationId)) {
        this.permissionCatalogLoading.set(false);
        this.permissionCatalogNotice.set(loaded
          ? 'You cannot view the full permission catalog. Only server-returned effective permissions are shown.'
          : 'Permission catalog access could not be verified. Only server-returned effective permissions are shown.');
        return;
      }
      this.accessApi.listPermissions().pipe(takeUntil(this.destroyed)).subscribe({
        next: (permissions) => {
          this.permissionCatalog.set(permissions);
          this.permissionCatalogLoading.set(false);
        },
        error: (error: unknown) => {
          this.permissionCatalogLoading.set(false);
          this.permissionCatalogNotice.set(`The permission catalog could not be loaded: ${normalizeApiError(error).message} Only server-returned effective permissions are shown.`);
        },
      });
    });
  }

  private currentScope(): { scopeType: AccessScope; scopeId: string } | null {
    const context = this.tenant.context();
    if (context.outletId) return { scopeType: 'OUTLET', scopeId: context.outletId };
    if (context.restaurantId) return { scopeType: 'RESTAURANT', scopeId: context.restaurantId };
    if (context.workspaceId) return { scopeType: 'WORKSPACE', scopeId: context.workspaceId };
    if (context.organizationId) return { scopeType: 'ORGANIZATION', scopeId: context.organizationId };
    return null;
  }

  private refreshPermissions(): void {
    this.capabilities.refreshCapabilities().pipe(takeUntil(this.destroyed)).subscribe((loaded) => {
      if (!loaded) this.error.set('The change was saved, but effective permissions could not be refreshed. Reload the page before continuing.');
    });
  }

  private emptyDraft(): { id: string; firstName: string; lastName: string; email: string; phone: string; status: AccountStatus } {
    return { id: '', firstName: '', lastName: '', email: '', phone: '', status: 'INVITED' };
  }
}
