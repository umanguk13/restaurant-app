import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subject, concatMap, debounceTime, distinctUntilChanged, forkJoin, from, map, takeUntil, toArray } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { AccessApiService, AccessPermission, AccessRole, RoleStatus } from '../access/access-api.service';

type RoleViewMode = 'list' | 'detail' | 'new' | 'edit';

@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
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
  readonly roles = signal<AccessRole[]>([]);
  readonly role = signal<AccessRole | null>(null);
  readonly permissions = signal<AccessPermission[]>([]);
  readonly assignedPermissionIds = signal<Set<string>>(new Set());
  readonly originalPermissionIds = signal<Set<string>>(new Set());
  readonly search = signal('');
  readonly permissionSearch = signal('');
  readonly roleStatusOptions: RoleStatus[] = ['ACTIVE', 'INACTIVE'];
  readonly isSystemRole = computed(() => this.role()?.code === 'INITIAL_ADMIN');
  readonly permissionGroups = computed(() => {
    const term = this.permissionSearch().trim().toLowerCase();
    const groups = new Map<string, AccessPermission[]>();
    for (const permission of this.permissions()) {
      if (permission.status !== 'ACTIVE') continue;
      if (term && ![permission.domain, permission.action, permission.scope, permission.name, permission.code].join(' ').toLowerCase().includes(term)) continue;
      const current = groups.get(permission.domain) ?? [];
      current.push(permission);
      groups.set(permission.domain, current);
    }
    return Array.from(groups.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([domain, permissions]) => ({ domain, permissions: permissions.sort((left, right) => left.scope.localeCompare(right.scope) || left.action.localeCompare(right.action)) }));
  });

  draft = { name: '', code: '', description: '', status: 'ACTIVE' as RoleStatus };

  ngOnInit(): void {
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
    if (this.isSystemRole()) return;
    const next = new Set(this.assignedPermissionIds());
    if (next.has(permission.id)) next.delete(permission.id);
    else next.add(permission.id);
    this.assignedPermissionIds.set(next);
  }

  saveRole(): void {
    if (this.saving()) return;
    if (!this.draft.name.trim()) {
      this.error.set('A role name is required.');
      return;
    }
    if (this.isSystemRole()) {
      this.error.set('The initial administrator role is system-critical and cannot be changed.');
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
      permissions: this.accessApi.listPermissions(),
      assigned: this.accessApi.listRolePermissions(id),
    }).pipe(takeUntil(this.destroyed)).subscribe({
      next: ({ role, permissions, assigned }) => {
        this.role.set(role);
        this.permissions.set(permissions);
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
    this.accessApi.listPermissions().pipe(takeUntil(this.destroyed)).subscribe({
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
