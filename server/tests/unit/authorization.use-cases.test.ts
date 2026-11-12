import { AppError } from '../../src/shared/errors/app-error';
import { createAuthorizationService } from '../../src/modules/authorization';

function createPermission(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'permission-1',
    code: 'restaurants.read.organization',
    name: 'Read restaurants',
    description: null,
    domain: 'restaurants',
    action: 'READ',
    scope: 'ORGANIZATION',
    status: 'ACTIVE',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  } as any;
}

function createService(overrides: Partial<any> = {}) {
  const dependencies = {
    users: { findByIdForAuth: jest.fn().mockResolvedValue({ id: 'user-1', organizationId: 'org-1', status: 'ACTIVE' }) },
    assignments: { listByUser: jest.fn().mockResolvedValue([]) },
    rolePermissions: { listByRole: jest.fn().mockResolvedValue([]) },
    organizations: { findById: jest.fn().mockImplementation(async (id: string) => (id === 'org-1' ? { id } : null)) },
    workspaces: { findById: jest.fn().mockImplementation(async (id: string) => (id === 'workspace-1' ? { id, organizationId: 'org-1' } : id === 'workspace-2' ? { id, organizationId: 'org-2' } : null)) },
    restaurants: { findById: jest.fn().mockImplementation(async (id: string) => (id === 'restaurant-1' ? { id, workspaceId: 'workspace-1' } : id === 'restaurant-2' ? { id, workspaceId: 'workspace-2' } : null)) },
    outlets: { findById: jest.fn().mockImplementation(async (id: string) => (id === 'outlet-1' ? { id, restaurantId: 'restaurant-1' } : id === 'outlet-2' ? { id, restaurantId: 'restaurant-2' } : null)) },
    ...overrides,
  };

  return createAuthorizationService(dependencies as any);
}

describe('authorization use cases', () => {
  const identity = {
    userId: 'user-1',
    organizationId: 'org-1',
    sessionId: 'session-1',
    status: 'ACTIVE' as const,
    issuedAt: new Date(),
    expiresAt: new Date(Date.now() + 60_000),
  };

  it('derives a restaurant binding from effective restaurant and outlet assignments only', async () => {
    const restaurantService = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([{
          assignment: { id: 'restaurant-assignment', scopeType: 'RESTAURANT', scopeId: 'restaurant-1' },
          role: { id: 'restaurant-role', status: 'ACTIVE' },
        }]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ scope: 'RESTAURANT' }) },
        ]),
      },
    });
    const outletService = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([{
          assignment: { id: 'outlet-assignment', scopeType: 'OUTLET', scopeId: 'outlet-1' },
          role: { id: 'outlet-role', status: 'ACTIVE' },
        }]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ scope: 'OUTLET' }) },
        ]),
      },
    });

    await expect(restaurantService.restaurantBoundScope(identity)).resolves.toEqual({
      restaurantId: 'restaurant-1',
      workspaceId: 'workspace-1',
      outletIds: [],
      restaurantWide: true,
    });
    await expect(outletService.restaurantBoundScope(identity)).resolves.toEqual({
      restaurantId: 'restaurant-1',
      workspaceId: 'workspace-1',
      outletIds: ['outlet-1'],
      restaurantWide: false,
    });
  });

  it('does not classify broader or multi-restaurant assignments as restaurant-bound', async () => {
    const workspaceService = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([{
          assignment: { id: 'workspace-assignment', scopeType: 'WORKSPACE', scopeId: 'workspace-1' },
          role: { id: 'workspace-role', status: 'ACTIVE' },
        }]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ scope: 'WORKSPACE' }) },
        ]),
      },
    });
    const multiRestaurantService = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([
          { assignment: { id: 'restaurant-a', scopeType: 'RESTAURANT', scopeId: 'restaurant-1' }, role: { id: 'role-a', status: 'ACTIVE' } },
          { assignment: { id: 'restaurant-b', scopeType: 'RESTAURANT', scopeId: 'restaurant-2' }, role: { id: 'role-b', status: 'ACTIVE' } },
        ]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ scope: 'RESTAURANT' }) },
        ]),
      },
      workspaces: {
        findById: jest.fn().mockImplementation(async (id: string) =>
          id === 'workspace-1' || id === 'workspace-2' ? { id, organizationId: 'org-1' } : null),
      },
      restaurants: {
        findById: jest.fn().mockImplementation(async (id: string) =>
          id === 'restaurant-1' ? { id, workspaceId: 'workspace-1' } :
            id === 'restaurant-2' ? { id, workspaceId: 'workspace-2' } : null),
      },
    });

    await expect(workspaceService.restaurantBoundScope(identity)).resolves.toBeNull();
    await expect(multiRestaurantService.restaurantBoundScope(identity)).resolves.toBeNull();
  });

  it('allows organization-scoped access to child restaurant resources', async () => {
    const service = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([
          {
            assignment: { id: 'assignment-1', scopeType: 'ORGANIZATION', scopeId: 'org-1' },
            role: { id: 'role-1', status: 'ACTIVE' },
          },
        ]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION', code: 'restaurants.read.organization' }) },
        ]),
      },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'restaurants', action: 'READ', scope: 'RESTAURANT' },
      { scopeType: 'RESTAURANT', scopeId: 'restaurant-1' },
    );

    expect(result.allowed).toBe(true);
    expect(result.matchedRoleId).toBe('role-1');
    expect(result.matchedAssignmentId).toBe('assignment-1');
  });

  it('allows workspace-scoped access to workspace resources', async () => {
    const service = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([
          {
            assignment: { id: 'assignment-2', scopeType: 'WORKSPACE', scopeId: 'workspace-1' },
            role: { id: 'role-2', status: 'ACTIVE' },
          },
        ]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ domain: 'workspaces', action: 'READ', scope: 'WORKSPACE', code: 'workspaces.read.workspace' }) },
        ]),
      },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'workspaces', action: 'READ', scope: 'WORKSPACE' },
      { scopeType: 'WORKSPACE', scopeId: 'workspace-1' },
    );

    expect(result.allowed).toBe(true);
  });

  it('allows restaurant-scoped access to outlet resources within the same restaurant', async () => {
    const service = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([
          {
            assignment: { id: 'assignment-3', scopeType: 'RESTAURANT', scopeId: 'restaurant-1' },
            role: { id: 'role-3', status: 'ACTIVE' },
          },
        ]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ domain: 'outlets', action: 'READ', scope: 'RESTAURANT', code: 'outlets.read.restaurant' }) },
        ]),
      },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'outlets', action: 'READ', scope: 'OUTLET' },
      { scopeType: 'OUTLET', scopeId: 'outlet-1' },
    );

    expect(result.allowed).toBe(true);
  });

  it('denies access across organizations', async () => {
    const service = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([
          {
            assignment: { id: 'assignment-4', scopeType: 'ORGANIZATION', scopeId: 'org-1' },
            role: { id: 'role-4', status: 'ACTIVE' },
          },
        ]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION', code: 'restaurants.read.organization' }) },
        ]),
      },
      restaurants: { findById: jest.fn().mockResolvedValue({ id: 'restaurant-2', workspaceId: 'workspace-2' }) },
      workspaces: { findById: jest.fn().mockResolvedValue({ id: 'workspace-2', organizationId: 'org-2' }) },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'restaurants', action: 'READ', scope: 'RESTAURANT' },
      { scopeType: 'RESTAURANT', scopeId: 'restaurant-2' },
    );

    expect(result.allowed).toBe(false);
    expect(result.denialReason).toBe('FORBIDDEN');
  });

  it('denies sibling restaurant access', async () => {
    const service = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([
          {
            assignment: { id: 'assignment-5', scopeType: 'RESTAURANT', scopeId: 'restaurant-1' },
            role: { id: 'role-5', status: 'ACTIVE' },
          },
        ]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ domain: 'outlets', action: 'READ', scope: 'RESTAURANT', code: 'outlets.read.restaurant' }) },
        ]),
      },
      outlets: { findById: jest.fn().mockResolvedValue({ id: 'outlet-2', restaurantId: 'restaurant-2' }) },
      restaurants: { findById: jest.fn().mockImplementation(async (id: string) => (id === 'restaurant-2' ? { id, workspaceId: 'workspace-2' } : { id: 'restaurant-1', workspaceId: 'workspace-1' })) },
      workspaces: { findById: jest.fn().mockImplementation(async (id: string) => ({ id, organizationId: id === 'workspace-1' ? 'org-1' : 'org-2' })) },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'outlets', action: 'READ', scope: 'OUTLET' },
      { scopeType: 'OUTLET', scopeId: 'outlet-2' },
    );

    expect(result.allowed).toBe(false);
    expect(result.denialReason).toBe('FORBIDDEN');
  });

  it('denies when no matching assignment exists', async () => {
    const service = createService({
      assignments: { listByUser: jest.fn().mockResolvedValue([]) },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'users', action: 'READ', scope: 'ORGANIZATION' },
      { scopeType: 'ORGANIZATION', scopeId: 'org-1' },
    );

    expect(result.allowed).toBe(false);
    expect(result.denialReason).toBe('FORBIDDEN');
  });

  it('denies when the matching permission is missing', async () => {
    const service = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([
          {
            assignment: { id: 'assignment-6', scopeType: 'ORGANIZATION', scopeId: 'org-1' },
            role: { id: 'role-6', status: 'ACTIVE' },
          },
        ]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ domain: 'roles', action: 'READ', scope: 'ORGANIZATION', code: 'roles.read.organization' }) },
        ]),
      },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'users', action: 'READ', scope: 'ORGANIZATION' },
      { scopeType: 'ORGANIZATION', scopeId: 'org-1' },
    );

    expect(result.allowed).toBe(false);
    expect(result.denialReason).toBe('FORBIDDEN');
  });

  it('denies inactive users', async () => {
    const service = createService({
      users: { findByIdForAuth: jest.fn().mockResolvedValue({ id: 'user-1', organizationId: 'org-1', status: 'SUSPENDED' }) },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'users', action: 'READ', scope: 'ORGANIZATION' },
      { scopeType: 'ORGANIZATION', scopeId: 'org-1' },
    );

    expect(result.allowed).toBe(false);
    expect(result.denialReason).toBe('FORBIDDEN');
  });

  it('denies permissions from inactive roles', async () => {
    const service = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([{
          assignment: { id: 'assignment-7', scopeType: 'ORGANIZATION', scopeId: 'org-1' },
          role: { id: 'role-7', status: 'INACTIVE' },
        }]),
      },
      rolePermissions: {
        listByRole: jest.fn().mockResolvedValue([
          { permission: createPermission({ domain: 'users', action: 'READ', scope: 'ORGANIZATION' }) },
        ]),
      },
    });

    const result = await service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'users', action: 'READ', scope: 'ORGANIZATION' },
      { scopeType: 'ORGANIZATION', scopeId: 'org-1' },
    );

    expect(result.allowed).toBe(false);
  });

  it('lists only effective capabilities and rejects a scope from another organization', async () => {
    const permission = createPermission({ domain: 'users', action: 'READ', scope: 'ORGANIZATION' });
    const listByRole = jest.fn()
      .mockResolvedValueOnce([{ permission }])
      .mockResolvedValue([]);
    const service = createService({
      assignments: {
        listByUser: jest.fn().mockResolvedValue([{
          assignment: { id: 'assignment-8', scopeType: 'ORGANIZATION', scopeId: 'org-1' },
          role: { id: 'role-8', status: 'ACTIVE' },
        }]),
      },
      rolePermissions: {
        listByRole,
      },
    });
    const identity = { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE' as const, issuedAt: new Date(), expiresAt: new Date() };

    await expect(service.capabilities(identity, { scopeType: 'ORGANIZATION', scopeId: 'org-1' }))
      .resolves.toEqual([{ domain: 'users', action: 'READ', scope: 'ORGANIZATION' }]);
    await expect(service.capabilities(identity, { scopeType: 'ORGANIZATION', scopeId: 'org-1' }))
      .resolves.toEqual([]);
    await expect(service.capabilities(identity, { scopeType: 'WORKSPACE', scopeId: 'workspace-2' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
  });

  it('lists many capabilities with a constant number of repository lookups', async () => {
    const permissions = Array.from({ length: 500 }, (_, index) => ({
      permission: createPermission({ domain: `domain-${index}`, action: 'READ', scope: 'ORGANIZATION' }),
    }));
    const listByRole = jest.fn().mockResolvedValue(permissions);
    const findUser = jest.fn().mockResolvedValue({ id: 'user-1', status: 'ACTIVE', organizationId: 'org-1' });
    const service = createService({
      users: { findByIdForAuth: findUser },
      assignments: {
        listByUser: jest.fn().mockResolvedValue([{
          assignment: { id: 'assignment-9', scopeType: 'ORGANIZATION', scopeId: 'org-1' },
          role: { id: 'role-9', status: 'ACTIVE' },
        }]),
      },
      rolePermissions: { listByRole },
    });
    const identity = { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE' as const, issuedAt: new Date(), expiresAt: new Date() };

    const result = await service.capabilities(identity, { scopeType: 'ORGANIZATION', scopeId: 'org-1' });

    expect(result).toHaveLength(500);
    expect(listByRole).toHaveBeenCalledTimes(1);
    expect(findUser).toHaveBeenCalledTimes(1);
  });

  it('fails closed when repository lookup fails', async () => {
    const service = createService({
      users: { findByIdForAuth: jest.fn().mockRejectedValue(new Error('db unavailable')) },
    });

    await expect(service.can(
      { userId: 'user-1', organizationId: 'org-1', sessionId: 'session-1', status: 'ACTIVE', issuedAt: new Date(), expiresAt: new Date() },
      { domain: 'users', action: 'READ', scope: 'ORGANIZATION' },
      { scopeType: 'ORGANIZATION', scopeId: 'org-1' },
    )).rejects.toMatchObject({ code: 'DATABASE_ERROR', status: 503 });
  });
});