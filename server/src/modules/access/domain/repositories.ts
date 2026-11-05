import {
  Permission,
  PermissionListQuery,
  Role,
  RoleCreateInput,
  RoleListQuery,
  RolePermission,
  RolePermissionView,
  RolePermissionCreateInput,
  RoleUpdateInput,
  User,
  UserCreateInput,
  UserListQuery,
  UserRoleAssignment,
  UserRoleAssignmentView,
  UserRoleAssignmentCreateInput,
  UserUpdateInput,
} from './entities';

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(organizationId: string, email: string): Promise<User | null>;
  list(query: UserListQuery): Promise<{ data: User[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>;
  create(input: UserCreateInput): Promise<User>;
  update(id: string, input: UserUpdateInput): Promise<User | null>;
}

export interface RoleRepository {
  findById(id: string): Promise<Role | null>;
  findByCode(organizationId: string, code: string): Promise<Role | null>;
  list(query: RoleListQuery): Promise<{ data: Role[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>;
  create(input: RoleCreateInput): Promise<Role>;
  update(id: string, input: RoleUpdateInput): Promise<Role | null>;
}

export interface PermissionRepository {
  findById(id: string): Promise<Permission | null>;
  findByCode(code: string): Promise<Permission | null>;
  list(query: PermissionListQuery): Promise<{ data: Permission[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>;
}

export interface RolePermissionRepository {
  listByRole(roleId: string): Promise<RolePermissionView[]>;
  assign(input: RolePermissionCreateInput & { roleId: string }): Promise<RolePermission>;
  remove(roleId: string, permissionId: string): Promise<boolean>;
  findByRoleAndPermission(roleId: string, permissionId: string): Promise<RolePermission | null>;
}

export interface UserRoleAssignmentRepository {
  listByUser(userId: string): Promise<UserRoleAssignmentView[]>;
  assign(input: UserRoleAssignmentCreateInput): Promise<UserRoleAssignment>;
  remove(userId: string, roleId: string, scopeType: string, scopeId: string): Promise<boolean>;
  findDuplicate(userId: string, roleId: string, scopeType: string, scopeId: string): Promise<UserRoleAssignment | null>;
}
