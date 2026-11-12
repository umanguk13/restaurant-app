import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subject, catchError, concatMap, debounceTime, distinctUntilChanged, forkJoin, from, map, of, switchMap, takeUntil, toArray } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService, AccessPermission, AccessRole, RoleStatus } from '../access/access-api.service';
import { PermissionMatrixChange, PermissionMatrixComponent, PermissionMatrixEntry } from '../access/permission-matrix.component';

type RoleViewMode = 'list' | 'detail' | 'new' | 'edit';

@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PermissionMatrixComponent],
  templateUrl: './roles.component.html',
  styleUrl: './roles.component.scss',
})
export class RolesComponent implements OnInit, OnDestroy {
  private readonly accessApi = inject(AccessApiService);
  private readonly tenant = inject(TenantContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyed = new Subject<void>();
  private readonly searchChanges = new Subject<string>();
  private pendingPermissionSaveError = '';

  readonly mode = signal<RoleViewMode>('list');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly permissionCatalogNotice = signal('');
  readonly roles = signal<AccessRole[]>([]);
  readonly role = signal<AccessRole | null>(null);
  readonly permissions = signal<AccessPermission[]>([]);
  readonly assignedPermissionIds = signal<Set<string>>(new Set());
  readonly originalPermissionIds = signal<Set<string>>(new Set());
  readonly search = signal('');
  readonly permissionSearch = signal('');
  readonly roleStatusOptions: RoleStatus[] = ['ACTIVE', 'INACTIVE'];
  readonly isSystemRole = computed(() => this.role()?.code === 'INITIAL_ADMIN');
  readonly permissionEntries = computed<PermissionMatrixEntry[]>(() => {
    const term = this.permissionSearch().trim().toLowerCase();
    const active = this.permissions().filter((permission) => permission.status === 'ACTIVE');
    const matchingRows = new Set(active.filter((permission) =>
      [permission.domain, permission.name, permission.code, permission.scope, permission.action]
        .join(' ').toLowerCase().includes(term)).map((permission) => `${permission.domain}:${permission.scope}`));
    return active.filter((permission) => matchingRows.has(`${permission.domain}:${permission.scope}`)).map((permission) => ({
          ...permission,
          checked: this.assignedPermissionIds().has(permission.id),
          disabled: !this.canChangePermission(permission),
        }));
  });
  readonly canSaveRole = computed(() => (this.mode() === 'new' || Boolean(this.role())) &&
    this.hasOrganizationCapability('roles', this.mode() === 'new' ? 'CREATE' : 'UPDATE'));

  draft = { name: '', code: '', description: '', status: 'ACTIVE' as RoleStatus };

  ngOnInit(): void {
    this.loadAdministrationCapabilities();
    this.searchChanges.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      takeUntil(this.destroyed),
    ).subscribe((search) => this.loadRoles(search));

    this.route.url.pipe(takeUntil(this.destroyed)).subscribe((segments) => {
      const paths = segments.map((segment) => segment.path);
      const id = this.route.snapshot.paramMap.get('id');
      const mode: RoleViewMode = paths.includes('new')
        ? 'new'
        : paths.includes('edit')
          ? 'edit'
          : id
            ? 'detail'
            : 'list';
      this.mode.set(mode);
      this.error.set('');
      this.notice.set('');
      if (mode === 'new') {
        this.role.set(null);
        this.draft = { name: '', code: '', description: '', status: 'ACTIVE' };
        this.loadPermissionCatalog();
      } else if (id) {
        this.loadRole(id);
      } else {
        this.loadRoles(this.search());
      }
    });

    this.tenant.contextChanged$.pipe(takeUntil(this.destroyed)).subscribe(() => {
      this.loadAdministrationCapabilities();
      this.roles.set([]);
      this.loadRoles(this.search());
      const id = this.route.snapshot.paramMap.get('id');
      if (id) this.loadRole(id);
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

  openRole(role: AccessRole): void {
    void this.router.navigate(['/roles', role.id]);
  }

  togglePermission(permission: AccessPermission): void {
    this.changePermissions({ ids: [permission.id], checked: !this.assignedPermissionIds().has(permission.id) });
  }

  changePermissions(change: PermissionMatrixChange): void {
    const permissions = change.ids.map((id) => this.permissions().find((permission) => permission.id === id));
    if (!permissions.length || permissions.some((permission) => !permission || !this.canChangePermission(permission))) {
      this.error.set('You do not have permission to change one or more selected actions.');
      return;
    }
    const next = new Set(this.assignedPermissionIds());
    for (const id of change.ids) {
      if (change.checked) next.add(id);
      else next.delete(id);
    }
    this.assignedPermissionIds.set(next);
  }

  private canChangePermission(permission: AccessPermission): boolean {
    if (!['new', 'edit'].includes(this.mode()) || this.isSystemRole() || this.saving() ||
        this.loading() || permission.status !== 'ACTIVE' || !this.canSaveRole()) return false;
    const removing = this.originalPermissionIds().has(permission.id);
    const organizationId = this.tenant.organizationId();
    return this.hasOrganizationCapability('permissions', removing ? 'REMOVE' : 'ASSIGN') &&
      (removing || Boolean(organizationId && this.capabilities.canAtScope(permission, 'ORGANIZATION', organizationId)));
  }

  private hasOrganizationCapability(domain: string, action: string): boolean {
    const organizationId = this.tenant.organizationId();
    return Boolean(organizationId && this.capabilities.canForScope({ domain, action, scope: 'ORGANIZATION' }, organizationId));
  }

  private loadAdministrationCapabilities(): void {
    const organizationId = this.tenant.organizationId();
    if (!organizationId) {
      this.error.set('An authenticated organization is required to manage roles.');
      return;
    }
    this.capabilities.loadForScope('ORGANIZATION', organizationId).pipe(takeUntil(this.destroyed)).subscribe((loaded) => {
      if (!loaded) this.error.set('Role editing permissions could not be verified. Changes are disabled.');
    });
  }

  saveRole(): void {
    if (this.saving()) return;
    if (this.loading()) {
      this.error.set('Wait for the role and permissions to finish loading before saving.');
      return;
    }
    if (!this.draft.name.trim()) {
      this.error.set('A role name is required.');
      return;
    }
    if (this.isSystemRole()) {
      this.error.set('The initial administrator role is system-critical and cannot be changed.');
      return;
    }
    if (!this.canSaveRole()) {
      this.error.set('You do not have permission to save this role.');
      return;
    }
    const changed = this.permissions().filter((permission) =>
      this.assignedPermissionIds().has(permission.id) !== this.originalPermissionIds().has(permission.id));
    if (changed.some((permission) => !this.canChangePermission(permission))) {
      this.error.set('You do not have permission to save one or more permission changes.');
      return;
    }
    const organizationId = this.tenant.organizationId();
    if (!organizationId) {
      this.error.set('An authenticated organization is required to manage roles.');
      return;
    }
    const code = this.draft.code.trim() || slug(this.draft.name);
    if (!code) {
      this.error.set('A valid role code is required.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const role = this.role();
    let savedRole: AccessRole | null = null;
    const saveMetadata = role
      ? this.accessApi.updateRole(role.id, {
        name: this.draft.name.trim(),
        code,
        description: this.draft.description.trim() || null,
        status: this.draft.status,
      })
      : this.accessApi.createRole({
        organizationId,
        name: this.draft.name.trim(),
        code,
        description: this.draft.description.trim() || null,
      });

    saveMetadata.pipe(
      concatMap((updatedRole) => {
        savedRole = updatedRole;
        return this.savePermissionChanges(updatedRole, role !== null).pipe(map(() => updatedRole));
      }),
      takeUntil(this.destroyed),
    ).subscribe({
      next: (savedRole) => {
        this.saving.set(false);
        this.notice.set('Role and permission changes saved.');
        this.refreshPermissions();
        void this.router.navigate(['/roles', savedRole.id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (savedRole) {
          this.pendingPermissionSaveError = `Role details were saved, but one or more permission changes failed. The role's current server state is being reloaded. ${normalizeApiError(error).message}`;
          void this.router.navigate(['/roles', savedRole.id, 'edit']).then((navigated) => {
            if (!navigated) {
              this.error.set(`${this.pendingPermissionSaveError} Open the role again to reconcile its permission mapping.`);
              this.pendingPermissionSaveError = '';
            }
          }).catch((navigationError: unknown) => {
            this.error.set(`${this.pendingPermissionSaveError} Could not open the saved role: ${normalizeApiError(navigationError).message}`);
            this.pendingPermissionSaveError = '';
          });
        } else {
          this.error.set(normalizeApiError(error).message);
        }
        this.loadRoles(this.search());
      },
    });
  }

  updateStatus(status: RoleStatus): void {
    const role = this.role();
    if (!role || this.saving() || this.isSystemRole() || status === role.status) return;
    if (!this.canSaveRole()) {
      this.error.set('You do not have permission to change this role status.');
      return;
    }
    if (status === 'INACTIVE' && !window.confirm(`Deactivate ${role.name}? Users will lose its effective permissions.`)) return;
    this.saving.set(true);
    this.error.set('');
    this.accessApi.updateRole(role.id, { status }).pipe(takeUntil(this.destroyed)).subscribe({
      next: (updated) => {
        this.role.set(updated);
        this.draft = { ...this.draft, status: updated.status };
        this.saving.set(false);
        this.notice.set(`Role status changed to ${updated.status}.`);
        this.refreshPermissions();
        this.loadRoles(this.search());
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(normalizeApiError(error).message);
      },
    });
  }

  private loadRoles(search: string): void {
    this.loading.set(true);
    this.error.set('');
    this.accessApi.listRoles({ page: 1, pageSize: 100, search }).pipe(takeUntil(this.destroyed)).subscribe({
      next: (result) => {
        this.roles.set(result.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(normalizeApiError(error).message);
      },
    });
  }

  private loadRole(id: string): void {
    this.loading.set(true);
    this.error.set('');
    const permissionSaveError = this.pendingPermissionSaveError;
    this.pendingPermissionSaveError = '';
    forkJoin({
      role: this.accessApi.getRole(id),
      permissions: this.requestPermissionCatalog(),
      assigned: this.accessApi.listRolePermissions(id),
    }).pipe(takeUntil(this.destroyed)).subscribe({
      next: ({ role, permissions, assigned }) => {
        this.role.set(role);
        const catalog = new Map(permissions.map((permission) => [permission.id, permission]));
        for (const { permission } of assigned) catalog.set(permission.id, permission);
        this.permissions.set([...catalog.values()]);
        const ids = new Set(assigned.map(({ permission }) => permission.id));
        this.assignedPermissionIds.set(ids);
        this.originalPermissionIds.set(new Set(ids));
        this.draft = { name: role.name, code: role.code, description: role.description ?? '', status: role.status };
        this.loading.set(false);
        if (permissionSaveError) this.error.set(permissionSaveError);
      },
      error: (error: unknown) => {
        this.role.set(null);
        this.loading.set(false);
        this.error.set(permissionSaveError
          ? `${permissionSaveError} Reload failed: ${normalizeApiError(error).message}`
          : normalizeApiError(error).message);
      },
    });
  }

  private loadPermissionCatalog(): void {
    this.loading.set(true);
    this.requestPermissionCatalog().pipe(takeUntil(this.destroyed)).subscribe({
      next: (permissions) => {
        this.permissions.set(permissions);
        this.assignedPermissionIds.set(new Set());
        this.originalPermissionIds.set(new Set());
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(normalizeApiError(error).message);
      },
    });
  }

  private requestPermissionCatalog(): Observable<AccessPermission[]> {
    this.permissionCatalogNotice.set('');
    const organizationId = this.tenant.organizationId();
    if (!organizationId) {
      this.permissionCatalogNotice.set('The permission catalog requires an authenticated organization.');
      return of([]);
    }
    return this.capabilities.loadForScope('ORGANIZATION', organizationId).pipe(
      switchMap((loaded) => {
        if (!loaded || !this.hasOrganizationCapability('permissions', 'READ')) {
          this.permissionCatalogNotice.set(loaded
            ? 'You cannot view the full permission catalog. Only existing role permissions are shown.'
            : 'Permission catalog access could not be verified. Only existing role permissions are shown.');
          return of([]);
        }
        return this.accessApi.listPermissions().pipe(catchError((error: unknown) => {
          this.permissionCatalogNotice.set(`The permission catalog could not be loaded: ${normalizeApiError(error).message} Only existing role permissions are shown.`);
          return of([]);
        }));
      }),
    );
  }

  private savePermissionChanges(role: AccessRole, existed: boolean): Observable<void> {
    const current = this.assignedPermissionIds();
    const original = existed ? this.originalPermissionIds() : new Set<string>();
    const toAdd = Array.from(current).filter((id) => !original.has(id));
    const toRemove = Array.from(original).filter((id) => !current.has(id));
    const operations: Array<Observable<void>> = [
      ...toAdd.map((id) => this.accessApi.assignRolePermission(role.id, id)),
      ...toRemove.map((id) => this.accessApi.removeRolePermission(role.id, id)),
    ];
    if (!operations.length) return new Observable<void>((subscriber) => { subscriber.next(); subscriber.complete(); });
    return from(operations).pipe(concatMap((operation) => operation), toArray(), map(() => undefined));
  }

  private refreshPermissions(): void {
    this.capabilities.refreshCapabilities().pipe(takeUntil(this.destroyed)).subscribe((loaded) => {
      if (!loaded) this.error.set('The change was saved, but effective permissions could not be refreshed. Reload the page before continuing.');
    });
  }
}

function slug(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}
