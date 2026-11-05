import { createPermissionUseCases, createRolePermissionUseCases, createRoleUseCases, createUserRoleUseCases, createUserUseCases } from '../../src/modules/access/application/use-cases';
import { Permission, Role, RolePermission, User, UserRoleAssignment, UserCreateInput, RoleCreateInput, RolePermissionCreateInput, UserRoleAssignmentCreateInput } from '../../src/modules/access/domain/entities';
import { PermissionRepository, RolePermissionRepository, RoleRepository, UserRepository, UserRoleAssignmentRepository } from '../../src/modules/access/domain/repositories';
import { OrganizationRepository, OutletRepository, RestaurantRepository, WorkspaceRepository } from '../../src/modules/tenancy/domain/repositories';
import { Organization, Outlet, Restaurant, Workspace } from '../../src/modules/tenancy/domain/entities';

function buildEntity<T>(value: T): T {
  return value;
}

function createUserRepository(overrides: Partial<UserRepository> = {}): jest.Mocked<UserRepository> {
  return {
    findById: jest.fn(),
    findByEmail: jest.fn(),
    list: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<UserRepository>;
}

function createRoleRepository(overrides: Partial<RoleRepository> = {}): jest.Mocked<RoleRepository> {
  return {
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<RoleRepository>;
}

function createPermissionRepository(overrides: Partial<PermissionRepository> = {}): jest.Mocked<PermissionRepository> {
  return {
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    ...overrides,
  } as jest.Mocked<PermissionRepository>;
}

function createRolePermissionRepository(overrides: Partial<RolePermissionRepository> = {}): jest.Mocked<RolePermissionRepository> {
  return {
    listByRole: jest.fn(),
    assign: jest.fn(),
    remove: jest.fn(),
    findByRoleAndPermission: jest.fn(),
    ...overrides,
  } as jest.Mocked<RolePermissionRepository>;
}

function createUserRoleAssignmentRepository(overrides: Partial<UserRoleAssignmentRepository> = {}): jest.Mocked<UserRoleAssignmentRepository> {
  return {
    listByUser: jest.fn(),
    assign: jest.fn(),
    remove: jest.fn(),
    findDuplicate: jest.fn(),
    ...overrides,
  } as jest.Mocked<UserRoleAssignmentRepository>;
}

function createOrganizationRepository(overrides: Partial<OrganizationRepository> = {}): jest.Mocked<OrganizationRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrganizationRepository>;
}

function createWorkspaceRepository(overrides: Partial<WorkspaceRepository> = {}): jest.Mocked<WorkspaceRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<WorkspaceRepository>;
}

function createRestaurantRepository(overrides: Partial<RestaurantRepository> = {}): jest.Mocked<RestaurantRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<RestaurantRepository>;
}

function createOutletRepository(overrides: Partial<OutletRepository> = {}): jest.Mocked<OutletRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<OutletRepository>;
}

describe('access use cases', () => {
  it('creates users with normalized email and a non-login invited default', async () => {
    const organization = buildEntity<Organization>({ id: 'org-1', name: 'Org', code: 'org', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const user = buildEntity<User>({
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.com',
      firstName: 'Test',
      lastName: 'User',
      displayName: 'Test User',
      phone: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const organizations = createOrganizationRepository({ findById: jest.fn().mockResolvedValue(organization) });
    const users = createUserRepository({ findByEmail: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue(user) });
    const useCases = createUserUseCases(users, organizations);

    const created = await useCases.create({ organizationId: 'org-1', email: 'USER@EXAMPLE.COM', firstName: 'Test', lastName: 'User' } satisfies UserCreateInput);

    expect(created).toEqual(user);
    expect(users.create).toHaveBeenCalledWith(expect.objectContaining({ email: 'user@example.com', displayName: 'Test User', status: 'INVITED' }));
  });

  it('rejects duplicate role codes within the same organization', async () => {
    const organization = buildEntity<Organization>({ id: 'org-1', name: 'Org', code: 'org', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const roles = createRoleRepository({ findByCode: jest.fn().mockResolvedValue(buildEntity<Role>({ id: 'role-1', organizationId: 'org-1', name: 'Existing', code: 'admin', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() })) });
    const organizations = createOrganizationRepository({ findById: jest.fn().mockResolvedValue(organization) });
    const useCases = createRoleUseCases(roles, organizations);

    await expect(useCases.create({ organizationId: 'org-1', name: 'Admin', code: 'admin' } satisfies RoleCreateInput)).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT', status: 409 });
  });

  it('protects the initial administrator role from metadata changes', async () => {
    const role = buildEntity<Role>({ id: 'role-1', organizationId: 'org-1', name: 'Initial Administrator', code: 'INITIAL_ADMIN', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const roles = createRoleRepository({ findById: jest.fn().mockResolvedValue(role) });
    const organizations = createOrganizationRepository();
    const useCases = createRoleUseCases(roles, organizations);

    await expect(useCases.update('role-1', { name: 'Changed' })).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT', status: 409 });
    expect(roles.update).not.toHaveBeenCalled();
  });

  it('lists permissions and gets a permission by id', async () => {
    const permission = buildEntity<Permission>({ id: 'perm-1', code: 'users.read.organization', name: 'Read users', description: null, domain: 'users', action: 'READ', scope: 'ORGANIZATION', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const permissions = createPermissionRepository({ findById: jest.fn().mockResolvedValue(permission), list: jest.fn().mockResolvedValue({ data: [permission], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }) });
    const useCases = createPermissionUseCases(permissions);

    expect(await useCases.get('perm-1')).toEqual(permission);
    expect(await useCases.list({ page: 1 })).toEqual({ data: [permission], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } });
  });

  it('protects permissions on the initial administrator role', async () => {
    const role = buildEntity<Role>({ id: 'role-1', organizationId: 'org-1', name: 'Initial Administrator', code: 'INITIAL_ADMIN', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const roles = createRoleRepository({ findById: jest.fn().mockResolvedValue(role) });
    const permissions = createPermissionRepository();
    const assignments = createRolePermissionRepository();
    const useCases = createRolePermissionUseCases(roles, permissions, assignments);

    await expect(useCases.remove('role-1', 'perm-1')).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT', status: 409 });
    expect(assignments.remove).not.toHaveBeenCalled();
  });

  it('prevents duplicate role-permission assignments', async () => {
    const role = buildEntity<Role>({ id: 'role-1', organizationId: 'org-1', name: 'Role', code: 'role', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const permission = buildEntity<Permission>({ id: 'perm-1', code: 'roles.read.organization', name: 'Read roles', description: null, domain: 'roles', action: 'READ', scope: 'ORGANIZATION', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const rolePermissions = createRolePermissionRepository({
      findByRoleAndPermission: jest.fn().mockResolvedValue(buildEntity<RolePermission>({ id: 'rp-1', roleId: 'role-1', permissionId: 'perm-1', createdAt: new Date(), updatedAt: new Date() })),
    });

    const roles = createRoleRepository({ findById: jest.fn().mockResolvedValue(role) });
    const permissions = createPermissionRepository({ findById: jest.fn().mockResolvedValue(permission) });
    const useCases = createRolePermissionUseCases(roles, permissions, rolePermissions);

    await expect(useCases.assign('role-1', { permissionId: 'perm-1' } satisfies RolePermissionCreateInput)).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT', status: 409 });
  });

  it('rejects user-role assignments that cross organizations', async () => {
    const user = buildEntity<User>({ id: 'user-1', organizationId: 'org-1', email: 'user@example.com', firstName: 'Test', lastName: 'User', displayName: null, phone: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const role = buildEntity<Role>({ id: 'role-1', organizationId: 'org-2', name: 'Role', code: 'role', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const organizations = createOrganizationRepository({ findById: jest.fn().mockResolvedValue(buildEntity<Organization>({ id: 'org-1', name: 'Org', code: 'org', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() })) });
    const workspaces = createWorkspaceRepository({ findById: jest.fn().mockResolvedValue(buildEntity<Workspace>({ id: 'workspace-1', organizationId: 'org-1', name: 'Workspace', code: 'ws', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() })) });
    const restaurants = createRestaurantRepository({ findById: jest.fn().mockResolvedValue(buildEntity<Restaurant>({ id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant', code: 'rest', status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US', createdAt: new Date(), updatedAt: new Date() })) });
    const outlets = createOutletRepository({ findById: jest.fn().mockResolvedValue(buildEntity<Outlet>({ id: 'outlet-1', restaurantId: 'restaurant-1', name: 'Outlet', code: 'out', addressLine1: '1 Main', city: 'City', country: 'US', status: 'ACTIVE', timezone: 'UTC', currency: 'USD', createdAt: new Date(), updatedAt: new Date() })) });
    const users = createUserRepository({ findById: jest.fn().mockResolvedValue(user) });
    const roles = createRoleRepository({ findById: jest.fn().mockResolvedValue(role) });
    const assignments = createUserRoleAssignmentRepository({ findDuplicate: jest.fn().mockResolvedValue(null) });
    const useCases = createUserRoleUseCases(users, roles, assignments, organizations, workspaces, restaurants, outlets);

    await expect(useCases.assign({ userId: 'user-1', roleId: 'role-1', scopeType: 'ORGANIZATION', scopeId: 'org-1' } satisfies UserRoleAssignmentCreateInput)).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT', status: 409 });
  });

  it('rejects duplicate user-role assignments at the same scope', async () => {
    const user = buildEntity<User>({ id: 'user-1', organizationId: 'org-1', email: 'user@example.com', firstName: 'Test', lastName: 'User', displayName: null, phone: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const role = buildEntity<Role>({ id: 'role-1', organizationId: 'org-1', name: 'Role', code: 'role', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const organization = buildEntity<Organization>({ id: 'org-1', name: 'Org', code: 'org', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const users = createUserRepository({ findById: jest.fn().mockResolvedValue(user) });
    const roles = createRoleRepository({ findById: jest.fn().mockResolvedValue(role) });
    const assignments = createUserRoleAssignmentRepository({ findDuplicate: jest.fn().mockResolvedValue(buildEntity<UserRoleAssignment>({ id: 'assignment-1', userId: 'user-1', roleId: 'role-1', scopeType: 'ORGANIZATION', scopeId: 'org-1', createdAt: new Date(), updatedAt: new Date() })) });
    const organizations = createOrganizationRepository({ findById: jest.fn().mockResolvedValue(organization) });
    const workspaces = createWorkspaceRepository({ findById: jest.fn().mockResolvedValue(null) });
    const restaurants = createRestaurantRepository({ findById: jest.fn().mockResolvedValue(null) });
    const outlets = createOutletRepository({ findById: jest.fn().mockResolvedValue(null) });
    const useCases = createUserRoleUseCases(users, roles, assignments, organizations, workspaces, restaurants, outlets);

    await expect(useCases.assign({ userId: 'user-1', roleId: 'role-1', scopeType: 'ORGANIZATION', scopeId: 'org-1' } satisfies UserRoleAssignmentCreateInput)).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT', status: 409 });
  });

  it('rejects assignments of inactive roles', async () => {
    const user = buildEntity<User>({ id: 'user-1', organizationId: 'org-1', email: 'user@example.com', firstName: 'Test', lastName: 'User', displayName: null, phone: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const role = buildEntity<Role>({ id: 'role-1', organizationId: 'org-1', name: 'Role', code: 'role', status: 'INACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const organization = buildEntity<Organization>({ id: 'org-1', name: 'Org', code: 'org', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const users = createUserRepository({ findById: jest.fn().mockResolvedValue(user) });
    const roles = createRoleRepository({ findById: jest.fn().mockResolvedValue(role) });
    const assignments = createUserRoleAssignmentRepository();
    const organizations = createOrganizationRepository({ findById: jest.fn().mockResolvedValue(organization) });
    const useCases = createUserRoleUseCases(
      users,
      roles,
      assignments,
      organizations,
      createWorkspaceRepository(),
      createRestaurantRepository(),
      createOutletRepository(),
    );

    await expect(useCases.assign({
      userId: 'user-1',
      roleId: 'role-1',
      scopeType: 'ORGANIZATION',
      scopeId: 'org-1',
    })).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT', status: 409 });
    expect(assignments.assign).not.toHaveBeenCalled();
  });

  it('lists assigned roles for a user', async () => {
    const user = buildEntity<User>({ id: 'user-1', organizationId: 'org-1', email: 'user@example.com', firstName: 'Test', lastName: 'User', displayName: null, phone: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const role = buildEntity<Role>({ id: 'role-1', organizationId: 'org-1', name: 'Role', code: 'role', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() });
    const assignments = createUserRoleAssignmentRepository({ listByUser: jest.fn().mockResolvedValue([{ assignment: buildEntity<UserRoleAssignment>({ id: 'assignment-1', userId: 'user-1', roleId: 'role-1', scopeType: 'ORGANIZATION', scopeId: 'org-1', createdAt: new Date(), updatedAt: new Date() }), role }]) });
    const users = createUserRepository({ findById: jest.fn().mockResolvedValue(user) });
    const roles = createRoleRepository({ findById: jest.fn().mockResolvedValue(role) });
    const organizations = createOrganizationRepository();
    const workspaces = createWorkspaceRepository();
    const restaurants = createRestaurantRepository();
    const outlets = createOutletRepository();
    const useCases = createUserRoleUseCases(users, roles, assignments, organizations, workspaces, restaurants, outlets);

    const result = await useCases.list('user-1');
    expect(result).toEqual([{ assignment: expect.objectContaining({ userId: 'user-1' }), role }]);
  });
});
