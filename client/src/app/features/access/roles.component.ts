import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccessService, RoleDefinition } from './access.service';

@Component({
  selector: 'app-roles-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './roles.component.html',
  styleUrl: './roles.component.scss',
})
export class RolesComponent {
  private readonly accessService = new AccessService();

  readonly roles = this.accessService.roles;
  readonly selectedRole = signal<RoleDefinition | null>(this.roles()[0]);
  readonly draftRole = signal<RoleDefinition | null>(this.roles()[0]);
  readonly searchTerm = signal('');
  readonly permissionActions = ['view', 'edit', 'create', 'delete'] as const;
  readonly permissionSearch = signal('');
  readonly saveMessage = signal('');
  readonly roleMatrix = computed(() => {
    const role = this.draftRole() ?? this.selectedRole();
    if (!role) return [];

    const grouped = new Map<string, { domain: string; actions: Array<{ action: string; allowed: boolean }> }>();
    for (const permission of role.permissions) {
      const current = grouped.get(permission.domain) ?? { domain: permission.domain, actions: [] };
      const existing = current.actions.find((item) => item.action === permission.action);
      if (existing) {
        existing.allowed = existing.allowed || permission.allowed;
      } else {
        current.actions.push({ action: permission.action, allowed: permission.allowed });
      }
      grouped.set(permission.domain, current);
    }

    return Array.from(grouped.values()).map((entry) => ({
      group: this.permissionGroup(entry.domain),
      domain: entry.domain,
      actions: this.permissionActions.map((action) => ({
        action,
        available: this.isActionAvailable(entry.domain, action),
        allowed: entry.actions.some((item) => item.action === action && item.allowed),
      })),
    }));
  });
  readonly filteredRoleMatrix = computed(() => {
    const term = this.permissionSearch().trim().toLowerCase();
    return this.roleMatrix().filter((entry) => !term || [entry.group, entry.domain].join(' ').toLowerCase().includes(term));
  });
  readonly filteredRoles = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    return this.roles().filter((role) => !term || [role.name, role.description, role.scope].join(' ').toLowerCase().includes(term));
  });
  readonly permissionDomainCount = computed(() => {
    const role = this.draftRole() ?? this.selectedRole();
    if (!role) return 0;
    return new Set(role.permissions.map((item) => item.domain)).size;
  });
  readonly hasUnsavedChanges = computed(() => {
    const current = this.selectedRole();
    const draft = this.draftRole();
    if (!current || !draft) return false;
    return JSON.stringify(current.permissions) !== JSON.stringify(draft.permissions);
  });

  readonly statusOptions = ['All', 'Active', 'Archived'];
  readonly scopeOptions = ['All', 'Organization', 'Restaurant', 'Outlet'];
  readonly actionLabels = ['view', 'edit', 'create', 'delete'];

  private permissionGroup(domain: string): string {
    if (['dashboard', 'restaurant', 'settings'].includes(domain)) return 'CORE';
    if (['pos', 'orders', 'kitchen'].includes(domain)) return 'SALES & ORDERING';
    if (['inventory', 'procurement', 'outlets'].includes(domain)) return 'OPERATIONS';
    if (['menu', 'customers', 'loyalty'].includes(domain)) return 'CATALOG & CUSTOMER';
    if (['payments', 'reports', 'analytics'].includes(domain)) return 'FINANCE & INSIGHTS';
    return 'ADMINISTRATION';
  }

  private isActionAvailable(domain: string, action: string): boolean {
    if (action === 'view') return true;
    return !['dashboard', 'kitchen', 'reports', 'analytics'].includes(domain) || action === 'edit';
  }

  selectRole(role: RoleDefinition): void {
    this.selectedRole.set(role);
    this.draftRole.set(structuredClone(role));
  }

  hasPermission(domain: string, action: string): boolean {
    const draft = this.draftRole();
    if (!draft) return false;
    return draft.permissions.some((item) => item.domain === domain && item.action === action && item.allowed);
  }

  togglePermission(domain: string, action: string): void {
    const draft = this.draftRole();
    if (!draft || !this.isActionAvailable(domain, action)) return;

    const permission = draft.permissions.find((item) => item.domain === domain && item.action === action);
    const nextPermissions = draft.permissions.filter((item) => !(item.domain === domain && item.action === action));
    nextPermissions.push({
      domain: domain as any,
      action: action as any,
      allowed: permission ? !permission.allowed : true,
      scope: draft.scope,
    });

    this.draftRole.set({ ...draft, permissions: nextPermissions });
  }

  setAllAccess(domain: string, value: boolean): void {
    const draft = this.draftRole();
    if (!draft) return;
    const actions = Array.from(new Set(draft.permissions.filter((permission) => permission.domain === domain).map((permission) => permission.action)));
    const nextPermissions = draft.permissions.filter((permission) => permission.domain !== domain);

    for (const action of this.permissionActions) {
      if (!this.isActionAvailable(domain, action)) continue;
      nextPermissions.push({
        domain: domain as any,
        action: action as any,
        allowed: value || actions.includes(action) ? value : false,
        scope: draft.scope,
      });
    }

    this.draftRole.set({
      ...draft,
      permissions: nextPermissions,
    });
  }

  saveRole(): void {
    const draft = this.draftRole();
    if (!draft) return;

    this.roles.update((current) => current.map((role) => (role.id === draft.id ? { ...draft, lastUpdated: new Date().toISOString().slice(0, 10) } : role)));
    this.selectedRole.set({ ...draft, lastUpdated: new Date().toISOString().slice(0, 10) });
    this.draftRole.set({ ...draft, lastUpdated: new Date().toISOString().slice(0, 10) });
    this.saveMessage.set('Role permissions saved');
  }

  resetRole(): void {
    this.draftRole.set(this.selectedRole() ? structuredClone(this.selectedRole()!) : null);
    this.saveMessage.set('Changes reset');
  }
}
