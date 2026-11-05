export type UUID = string;

export type OwnershipScope = 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';
export type UserStatus = 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'INACTIVE';
export type RoleStatus = 'ACTIVE' | 'INACTIVE';
export type PermissionStatus = 'ACTIVE' | 'INACTIVE';
export type PermissionAction = 'READ' | 'CREATE' | 'UPDATE' | 'DELETE' | 'ASSIGN' | 'REMOVE' | 'MANAGE' | 'EXECUTE' | 'PLACE' | 'CONFIRM' | 'CANCEL' | 'STATUS' | 'TRANSITION' | 'REPRINT' | 'VOID' | 'OPENING' | 'ADJUST' | 'TRANSFER' | 'RESERVE' | 'RELEASE' | 'CONSUME' | 'SUBMIT' | 'APPROVE' | 'REJECT' | 'POST' | 'MARK_PAID' | 'CAPTURE' | 'PROCESS' | 'DISMISS' | 'READ_ALL' | 'DEACTIVATE' | 'NO_SHOW' | 'CHECK_IN' | 'CHECK_OUT' | 'CORRECT' | 'OVERRIDE' | 'CALCULATE' | 'RECALCULATE' | 'EXPORT' | 'ACTIVATE' | 'CLOSE' | 'RECONCILE' | 'RESPOND' | 'RESOLVE' | 'HIDE' | 'COMPLETE' | 'SCHEDULE' | 'START' | 'PAUSE' | 'RESUME' | 'ARCHIVE' | 'MANAGE_MEMBERS' | 'PREPARE' | 'REDEEM' | 'REFUND' | 'CREDIT' | 'DEBIT' | 'PREVIEW';
export type PermissionDomain = 'audit' | 'organizations' | 'workspaces' | 'restaurants' | 'outlets' | 'settings' | 'menu' | 'menu-categories' | 'menu-items' | 'modifier-groups' | 'modifiers' | 'tax-categories' | 'menu-item-prices' | 'menu-item-availability' | 'orders' | 'online-ordering' | 'customers' | 'customer-addresses' | 'customer-orders' | 'loyalty-programs' | 'loyalty-accounts' | 'loyalty-transactions' | 'loyalty-rewards' | 'reporting-reports' | 'reporting-definitions' | 'reporting-metrics' | 'notifications' | 'workforce-staff' | 'workforce-outlet-assignments' | 'workforce-departments' | 'workforce-job-titles' | 'workforce-shifts' | 'workforce-shift-assignments' | 'workforce-attendance' | 'workforce-availability' | 'workforce-leave-types' | 'workforce-leave-policies' | 'workforce-leave-balances' | 'workforce-leave-requests' | 'workforce-holidays' | 'workforce-workday-rules' | 'workforce-schedule' | 'workforce-calendar' | 'workforce-performance' | 'workforce-performance-targets' | 'workforce-performance-periods' | 'expenses' | 'expenses-categories' | 'expenses-petty-cash' | 'expenses-attachments' | 'expenses-analytics' | 'feedback' | 'feedback-categories' | 'feedback-moderation' | 'feedback-followups' | 'feedback-attachments' | 'feedback-analytics' | 'crm-segments' | 'crm-campaigns' | 'crm-templates' | 'crm-preferences' | 'crm-analytics' | 'stored-value-gift-cards' | 'stored-value-wallets' | 'stored-value-analytics' | 'integration-diagnostics' | 'aggregator-integrations' | 'aggregator-events' | 'kitchen' | 'kitchen-stations' | 'kot' | 'kot-items' | 'inventory' | 'inventory-stock' | 'inventory-movements' | 'inventory-reorder' | 'inventory-recipes' | 'procurement-suppliers' | 'procurement-purchase-orders' | 'procurement-goods-receipts' | 'payments' | 'refunds' | 'users' | 'roles' | 'permissions';

export interface BaseAccessEntity {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

export interface User extends BaseAccessEntity {
  organizationId: UUID;
  email: string;
  firstName: string;
  lastName: string;
  displayName?: string | null;
  phone?: string | null;
  status: UserStatus;
}

export interface Role extends BaseAccessEntity {
  organizationId: UUID;
  name: string;
  code: string;
  description?: string | null;
  status: RoleStatus;
}

export interface Permission extends BaseAccessEntity {
  code: string;
  name: string;
  description?: string | null;
  domain: PermissionDomain;
  action: PermissionAction;
  scope: OwnershipScope;
  status: PermissionStatus;
}

export interface UserRoleAssignment extends BaseAccessEntity {
  userId: UUID;
  roleId: UUID;
  scopeType: OwnershipScope;
  scopeId: UUID;
}

export interface RolePermission extends BaseAccessEntity {
  roleId: UUID;
  permissionId: UUID;
}

export interface UserRoleAssignmentView {
  assignment: UserRoleAssignment;
  role: Role;
}

export interface RolePermissionView {
  assignment: RolePermission;
  permission: Permission;
}

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  status?: string;
}

export interface UserListQuery extends PaginationQuery {
  organizationId?: UUID;
  restaurantId?: UUID;
  email?: string;
  search?: string;
}

export interface RoleListQuery extends PaginationQuery {
  organizationId?: UUID;
  search?: string;
}

export interface PermissionListQuery extends PaginationQuery {
  domain?: string;
  action?: string;
  scope?: OwnershipScope;
}

export interface UserCreateInput {
  organizationId: UUID;
  email: string;
  firstName: string;
  lastName: string;
  displayName?: string | null;
  phone?: string | null;
  status?: UserStatus;
  initialPasswordHash?: string;
}

export interface UserUpdateInput {
  email?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string | null;
  phone?: string | null;
  status?: UserStatus;
}

export interface RoleCreateInput {
  organizationId: UUID;
  name: string;
  code: string;
  description?: string | null;
  status?: RoleStatus;
}

export interface RoleUpdateInput {
  name?: string;
  code?: string;
  description?: string | null;
  status?: RoleStatus;
}

export interface UserRoleAssignmentCreateInput {
  userId: UUID;
  roleId: UUID;
  scopeType: OwnershipScope;
  scopeId: UUID;
}

export interface RolePermissionCreateInput {
  permissionId: UUID;
}

export interface PagedResult<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
