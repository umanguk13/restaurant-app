import { Injectable, signal } from '@angular/core';

export type UserStatus = 'Active' | 'Invited' | 'Suspended' | 'Inactive';
export type RoleType = 'System' | 'Custom';
export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'approve' | 'refund' | 'adjust' | 'configure';
export type PermissionDomain = 'dashboard' | 'pos' | 'orders' | 'kitchen' | 'inventory' | 'procurement' | 'menu' | 'customers' | 'loyalty' | 'payments' | 'reports' | 'analytics' | 'restaurant' | 'outlets' | 'users' | 'roles' | 'settings';
export type ScopeLevel = 'Organization' | 'Workspace' | 'Restaurant' | 'Outlet';

export interface PermissionEntry {
  domain: PermissionDomain;
  action: PermissionAction;
  allowed: boolean;
  scope: ScopeLevel;
}

export interface UserAccount {
  id: string;
  firstName?: string;
  lastName?: string;
  name: string;
  email: string;
  phone: string;
  status: UserStatus;
  roleIds: string[];
  roleNames: string[];
  organization: string;
  workspace: string;
  restaurant: string;
  outlets: string[];
  createdAt: string;
  lastLogin: string;
  access: PermissionEntry[];
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  type: RoleType;
  scope: ScopeLevel;
  status: 'Active' | 'Archived';
  userCount: number;
  lastUpdated: string;
  permissions: PermissionEntry[];
}

const mockUsers: UserAccount[] = [
  {
    id: 'u-101',
    name: 'Rahul Shah',
    email: 'rahul.shah@royalspice.in',
    phone: '+91 98980 12345',
    status: 'Active',
    roleIds: ['r-restaurant-manager'],
    roleNames: ['Restaurant Manager'],
    organization: 'Acme Foods',
    workspace: 'Default Workspace',
    restaurant: 'Royal Spice Restaurant',
    outlets: ['Main Outlet', 'Satellite Outlet'],
    createdAt: '2025-02-10',
    lastLogin: '2026-09-20 18:42',
    access: [
      { domain: 'orders', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'orders', action: 'create', allowed: true, scope: 'Restaurant' },
      { domain: 'orders', action: 'edit', allowed: true, scope: 'Restaurant' },
      { domain: 'payments', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'payments', action: 'refund', allowed: true, scope: 'Outlet' },
      { domain: 'users', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'users', action: 'create', allowed: false, scope: 'Restaurant' },
    ],
  },
  {
    id: 'u-102',
    name: 'Priya Mehta',
    email: 'priya.mehta@royalspice.in',
    phone: '+91 98765 43210',
    status: 'Invited',
    roleIds: ['r-outlet-manager'],
    roleNames: ['Outlet Manager'],
    organization: 'Acme Foods',
    workspace: 'Default Workspace',
    restaurant: 'Royal Spice Restaurant',
    outlets: ['Cafe Outlet'],
    createdAt: '2026-09-01',
    lastLogin: 'Not yet',
    access: [
      { domain: 'orders', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'kitchen', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'payments', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'users', action: 'view', allowed: false, scope: 'Outlet' },
    ],
  },
  {
    id: 'u-103',
    name: 'Amit Patel',
    email: 'amit.patel@royalspice.in',
    phone: '+91 99111 77888',
    status: 'Suspended',
    roleIds: ['r-cashier'],
    roleNames: ['Cashier'],
    organization: 'Acme Foods',
    workspace: 'Default Workspace',
    restaurant: 'Royal Spice Restaurant',
    outlets: ['Main Outlet'],
    createdAt: '2023-11-12',
    lastLogin: '2026-09-18 13:10',
    access: [
      { domain: 'pos', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'pos', action: 'create', allowed: true, scope: 'Outlet' },
      { domain: 'payments', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'inventory', action: 'adjust', allowed: false, scope: 'Outlet' },
    ],
  },
  {
    id: 'u-104',
    name: 'Neha Shah',
    email: 'neha.shah@royalspice.in',
    phone: '+91 98666 44012',
    status: 'Active',
    roleIds: ['r-inventory-manager'],
    roleNames: ['Inventory Manager'],
    organization: 'Acme Foods',
    workspace: 'Default Workspace',
    restaurant: 'Royal Spice Restaurant',
    outlets: ['Main Outlet', 'Satellite Outlet', 'Cafe Outlet'],
    createdAt: '2024-01-18',
    lastLogin: '2026-09-21 09:10',
    access: [
      { domain: 'inventory', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'inventory', action: 'adjust', allowed: true, scope: 'Restaurant' },
      { domain: 'procurement', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'reports', action: 'export', allowed: true, scope: 'Restaurant' },
    ],
  },
];

const mockRoles: RoleDefinition[] = [
  {
    id: 'r-platform-super-admin',
    name: 'Platform Super Admin',
    description: 'Global platform access across the restaurant operations group.',
    type: 'System',
    scope: 'Organization',
    status: 'Active',
    userCount: 2,
    lastUpdated: '2026-09-05',
    permissions: [
      { domain: 'dashboard', action: 'view', allowed: true, scope: 'Organization' },
      { domain: 'users', action: 'view', allowed: true, scope: 'Organization' },
      { domain: 'roles', action: 'configure', allowed: true, scope: 'Organization' },
      { domain: 'restaurant', action: 'configure', allowed: true, scope: 'Organization' },
      { domain: 'analytics', action: 'view', allowed: true, scope: 'Organization' },
    ],
  },
  {
    id: 'r-restaurant-manager',
    name: 'Restaurant Manager',
    description: 'Manages restaurant operations and metrics across active outlets.',
    type: 'System',
    scope: 'Restaurant',
    status: 'Active',
    userCount: 4,
    lastUpdated: '2026-08-16',
    permissions: [
      { domain: 'orders', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'orders', action: 'edit', allowed: true, scope: 'Restaurant' },
      { domain: 'payments', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'payments', action: 'refund', allowed: true, scope: 'Outlet' },
      { domain: 'inventory', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'users', action: 'view', allowed: true, scope: 'Restaurant' },
    ],
  },
  {
    id: 'r-outlet-manager',
    name: 'Outlet Manager',
    description: 'Supports one outlet and local operational management.',
    type: 'System',
    scope: 'Outlet',
    status: 'Active',
    userCount: 3,
    lastUpdated: '2026-08-09',
    permissions: [
      { domain: 'orders', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'kitchen', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'inventory', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'payments', action: 'view', allowed: true, scope: 'Outlet' },
    ],
  },
  {
    id: 'r-cashier',
    name: 'Cashier',
    description: 'Handles point-of-sale collection and payment verification.',
    type: 'System',
    scope: 'Outlet',
    status: 'Active',
    userCount: 6,
    lastUpdated: '2026-07-28',
    permissions: [
      { domain: 'pos', action: 'view', allowed: true, scope: 'Outlet' },
      { domain: 'pos', action: 'create', allowed: true, scope: 'Outlet' },
      { domain: 'payments', action: 'view', allowed: true, scope: 'Outlet' },
    ],
  },
  {
    id: 'r-inventory-manager',
    name: 'Inventory Manager',
    description: 'Owns stock visibility, adjustments, and low-stock actions.',
    type: 'System',
    scope: 'Restaurant',
    status: 'Active',
    userCount: 2,
    lastUpdated: '2026-07-15',
    permissions: [
      { domain: 'inventory', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'inventory', action: 'adjust', allowed: true, scope: 'Restaurant' },
      { domain: 'procurement', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'reports', action: 'export', allowed: true, scope: 'Restaurant' },
    ],
  },
  {
    id: 'r-custom-delivery-admin',
    name: 'Delivery Operations Lead',
    description: 'Custom role for coordinated delivery operations and customer communication.',
    type: 'Custom',
    scope: 'Restaurant',
    status: 'Active',
    userCount: 1,
    lastUpdated: '2026-09-12',
    permissions: [
      { domain: 'orders', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'customers', action: 'view', allowed: true, scope: 'Restaurant' },
      { domain: 'payments', action: 'view', allowed: true, scope: 'Restaurant' },
    ],
  },
];

@Injectable({ providedIn: 'root' })
export class AccessService {
  readonly users = signal<UserAccount[]>(mockUsers);
  readonly roles = signal<RoleDefinition[]>(mockRoles);

  getUserSummary() {
    const users = this.users();
    return {
      totalUsers: users.length,
      activeUsers: users.filter((user) => user.status === 'Active').length,
      invited: users.filter((user) => user.status === 'Invited').length,
      suspended: users.filter((user) => user.status === 'Suspended').length,
      multiOutletUsers: users.filter((user) => user.outlets.length > 1).length,
    };
  }

  filterUsers(search: string, status: string, role: string, restaurant: string, outlet: string): UserAccount[] {
    const query = search.trim().toLowerCase();
    return this.users().filter((user) => {
      const matchesSearch = !query || [user.name, user.email, user.phone].join(' ').toLowerCase().includes(query);
      const matchesStatus = status === 'All' || user.status === status;
      const matchesRole = role === 'All' || user.roleNames.includes(role);
      const matchesRestaurant = restaurant === 'All' || user.restaurant === restaurant;
      const matchesOutlet = outlet === 'All' || user.outlets.some((item) => item === outlet);
      return matchesSearch && matchesStatus && matchesRole && matchesRestaurant && matchesOutlet;
    });
  }

  findUserById(id: string): UserAccount | undefined {
    return this.users().find((user) => user.id === id);
  }

  findRoleById(id: string): RoleDefinition | undefined {
    return this.roles().find((role) => role.id === id);
  }

  getRoleMatrix(role: RoleDefinition) {
    const domains = Array.from(new Set(role.permissions.map((item) => item.domain)));
    return domains.map((domain) => ({
      domain,
      actions: role.permissions.filter((item) => item.domain === domain),
    }));
  }

  getNoAccessState() {
    return {
      title: 'You do not have access to this feature.',
      requiredPermission: 'Users → Create',
      scope: 'Current restaurant scope',
      guidance: 'Contact your restaurant administrator if you need access.',
    };
  }

  getUser(id: string): UserAccount | undefined {
    return this.users().find((user) => user.id === id);
  }

  saveUser(user: UserAccount): void {
    this.users.update((current) => current.some((item) => item.id === user.id)
      ? current.map((item) => item.id === user.id ? user : item)
      : [user, ...current]);
  }

  getAllRoles(): RoleDefinition[] {
    return this.roles();
  }

  getRole(id: string): RoleDefinition | undefined {
    return this.roles().find((role) => role.id === id);
  }

  createRole(role: RoleDefinition): RoleDefinition {
    this.roles.set([role, ...this.roles()]);
    return role;
  }

  updateRole(id: string, updates: Partial<RoleDefinition>): RoleDefinition | undefined {
    let updated: RoleDefinition | undefined;
    this.roles.update((current) => current.map((role) => {
      if (role.id !== id) return role;
      updated = { ...role, ...updates };
      return updated;
    }));
    return updated;
  }

  deleteRole(id: string): void {
    this.roles.update((current) => current.filter((role) => role.id !== id));
  }
}
