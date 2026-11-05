import { AppError } from '../../../shared/errors/app-error';
import { OrganizationRepository, OutletRepository, RestaurantRepository, WorkspaceRepository } from '../../tenancy/domain/repositories';
import { Permission, PermissionListQuery, Role, RoleCreateInput, RoleListQuery, RolePermission, RolePermissionCreateInput, RolePermissionView, RoleUpdateInput, User, UserCreateInput, UserListQuery, UserRoleAssignment, UserRoleAssignmentCreateInput, UserRoleAssignmentView, UserUpdateInput } from '../domain/entities';
import { PermissionRepository, RolePermissionRepository, RoleRepository, UserRepository, UserRoleAssignmentRepository } from '../domain/repositories';

function notFound(resource: string): AppError {
  return new AppError('NOT_FOUND', `${resource} not found`, 404);
}

function conflict(message: string, details: Record<string, unknown> = {}): AppError {
  return new AppError('RESOURCE_CONFLICT', message, 409, details);
}

async function resolveScopeOrganizationId(
  scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET',
  scopeId: string,
  organizations: OrganizationRepository,
  workspaces: WorkspaceRepository,
  restaurants: RestaurantRepository,
  outlets: OutletRepository,
): Promise<string> {
  if (scopeType === 'ORGANIZATION') {
    const organization = await organizations.findById(scopeId);
    if (!organization) throw notFound('Organization');
    return organization.id;
  }

  if (scopeType === 'WORKSPACE') {
    const workspace = await workspaces.findById(scopeId);
    if (!workspace) throw notFound('Workspace');
    return workspace.organizationId;
  }

  if (scopeType === 'RESTAURANT') {
    const restaurant = await restaurants.findById(scopeId);
    if (!restaurant) throw notFound('Restaurant');
    const workspace = await workspaces.findById(restaurant.workspaceId);
    if (!workspace) throw notFound('Workspace');
    return workspace.organizationId;
  }

  const outlet = await outlets.findById(scopeId);
  if (!outlet) throw notFound('Outlet');
  const restaurant = await restaurants.findById(outlet.restaurantId);
  if (!restaurant) throw notFound('Restaurant');
  const workspace = await workspaces.findById(restaurant.workspaceId);
  if (!workspace) throw notFound('Workspace');
  return workspace.organizationId;
}

export function createUserUseCases(repository: UserRepository, organizations: OrganizationRepository) {
  return {
    create: async (input: UserCreateInput): Promise<User> => {
      const organization = await organizations.findById(input.organizationId);
      if (!organization) throw notFound('Organization');

      const email = input.email.trim().toLowerCase();
      const existing = await repository.findByEmail(input.organizationId, email);
      if (existing) throw conflict('A user with the same email already exists in this organization.', { email: ['Duplicate email'] });

      return repository.create({
        ...input,
        email,
        displayName: input.displayName?.trim() || `${input.firstName} ${input.lastName}`.trim(),
        phone: input.phone?.trim() || null,
        status: input.status ?? 'INVITED',
      });
    },
    get: async (id: string): Promise<User> => {
      const item = await repository.findById(id);
      if (!item) throw notFound('User');
      return item;
    },
    list: (query: UserListQuery) => repository.list(query),
    update: async (id: string, input: UserUpdateInput): Promise<User> => {
      const current = await repository.findById(id);
      if (!current) throw notFound('User');
      if (input.email) {
        const email = input.email.trim().toLowerCase();
        const duplicate = await repository.findByEmail(current.organizationId, email);
        if (duplicate && duplicate.id !== id) throw conflict('A user with the same email already exists in this organization.', { email: ['Duplicate email'] });
        input = { ...input, email };
      }
      const updated = await repository.update(id, input);
      if (!updated) throw notFound('User');
      return updated;
    },
  };
}

export function createRoleUseCases(repository: RoleRepository, organizations: OrganizationRepository) {
  return {
    create: async (input: RoleCreateInput): Promise<Role> => {
      const organization = await organizations.findById(input.organizationId);
      if (!organization) throw notFound('Organization');
      const duplicate = await repository.findByCode(input.organizationId, input.code);
      if (duplicate) throw conflict('A role with the same code already exists in this organization.', { code: ['Duplicate code'] });
      return repository.create({ ...input, status: input.status ?? 'ACTIVE' });
    },
    get: async (id: string): Promise<Role> => {
      const item = await repository.findById(id);
      if (!item) throw notFound('Role');
      return item;
    },
    list: (query: RoleListQuery) => repository.list(query),
    update: async (id: string, input: RoleUpdateInput): Promise<Role> => {
      const current = await repository.findById(id);
      if (!current) throw notFound('Role');
      if (current.code === 'INITIAL_ADMIN') {
        throw conflict('The initial administrator role is system-critical and cannot be modified.');
      }
      if (input.code) {
        const duplicate = await repository.findByCode(current.organizationId, input.code);
        if (duplicate && duplicate.id !== id) throw conflict('A role with the same code already exists in this organization.', { code: ['Duplicate code'] });
      }
      const updated = await repository.update(id, input);
      if (!updated) throw notFound('Role');
      return updated;
    },
  };
}

export function createPermissionUseCases(repository: PermissionRepository) {
  return {
    get: async (id: string): Promise<Permission> => {
      const item = await repository.findById(id);
      if (!item) throw notFound('Permission');
      return item;
    },
    list: (query: PermissionListQuery) => repository.list(query),
  };
}

export function createRolePermissionUseCases(
  roles: RoleRepository,
  permissions: PermissionRepository,
  assignments: RolePermissionRepository,
) {
  return {
    list: async (roleId: string): Promise<RolePermissionView[]> => {
      const role = await roles.findById(roleId);
      if (!role) throw notFound('Role');
      return assignments.listByRole(roleId);
    },
    assign: async (roleId: string, input: RolePermissionCreateInput): Promise<RolePermission> => {
      const role = await roles.findById(roleId);
      if (!role) throw notFound('Role');
      if (role.code === 'INITIAL_ADMIN') {
        throw conflict('Permissions on the initial administrator role cannot be modified.');
      }
      const permission = await permissions.findById(input.permissionId);
      if (!permission) throw notFound('Permission');
      if (permission.status !== 'ACTIVE') {
        throw conflict('Inactive permissions cannot be assigned to a role.');
      }
      const existing = await assignments.findByRoleAndPermission(roleId, input.permissionId);
      if (existing) throw conflict('The permission is already assigned to this role.', { permissionId: ['Duplicate assignment'] });
      return assignments.assign({ roleId, permissionId: input.permissionId });
    },
    remove: async (roleId: string, permissionId: string): Promise<void> => {
      const role = await roles.findById(roleId);
      if (!role) throw notFound('Role');
      if (role.code === 'INITIAL_ADMIN') {
        throw conflict('Permissions on the initial administrator role cannot be modified.');
      }
      if (!await assignments.remove(roleId, permissionId)) throw notFound('Role permission');
    },
  };
}

export function createUserRoleUseCases(
  users: UserRepository,
  roles: RoleRepository,
  assignments: UserRoleAssignmentRepository,
  organizations: OrganizationRepository,
  workspaces: WorkspaceRepository,
  restaurants: RestaurantRepository,
  outlets: OutletRepository,
) {
  return {
    list: async (userId: string): Promise<UserRoleAssignmentView[]> => {
      const user = await users.findById(userId);
      if (!user) throw notFound('User');
      return assignments.listByUser(userId);
    },
    assign: async (input: UserRoleAssignmentCreateInput): Promise<UserRoleAssignment> => {
      const user = await users.findById(input.userId);
      if (!user) throw notFound('User');
      const role = await roles.findById(input.roleId);
      if (!role) throw notFound('Role');
      if (role.status !== 'ACTIVE') {
        throw conflict('Inactive roles cannot be assigned to users.');
      }
      if (role.organizationId !== user.organizationId) {
        throw conflict('Role and user must belong to the same organization.', { roleId: ['Cross-organization assignment is not allowed'] });
      }

      const scopeOrganizationId = await resolveScopeOrganizationId(input.scopeType, input.scopeId, organizations, workspaces, restaurants, outlets);
      if (scopeOrganizationId !== user.organizationId || scopeOrganizationId !== role.organizationId) {
        throw conflict('Assignment scope must belong to the same organization as the user and role.', { scopeId: ['Cross-organization assignment is not allowed'] });
      }

      const duplicate = await assignments.findDuplicate(input.userId, input.roleId, input.scopeType, input.scopeId);
      if (duplicate) throw conflict('The role is already assigned to this user at the requested scope.', { roleId: ['Duplicate assignment'] });

      return assignments.assign(input);
    },
    remove: async (input: UserRoleAssignmentCreateInput): Promise<void> => {
      const user = await users.findById(input.userId);
      if (!user) throw notFound('User');
      const role = await roles.findById(input.roleId);
      if (!role) throw notFound('Role');
      if (role.organizationId !== user.organizationId) {
        throw conflict('Role and user must belong to the same organization.', { roleId: ['Cross-organization assignment is not allowed'] });
      }
      if (!await assignments.remove(input.userId, input.roleId, input.scopeType, input.scopeId)) {
        throw notFound('User role assignment');
      }
    },
  };
}
