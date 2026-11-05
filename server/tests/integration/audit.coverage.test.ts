import { Request, Response } from 'express';
import * as passwordHasherModule from '../../src/modules/auth/infrastructure/password-hasher';
import * as authUseCasesModule from '../../src/modules/auth/application/use-cases';
import * as accessUseCasesModule from '../../src/modules/access/application/use-cases';
import * as tenancyUseCasesModule from '../../src/modules/tenancy/application/use-cases';
import { SequelizeAuthUserRepository, SequelizeSessionRepository } from '../../src/modules/auth/infrastructure/repositories';
import { createAuthControllers } from '../../src/modules/auth/presentation/controllers';
import { SequelizeAuditLogRepository } from '../../src/modules/audit/infrastructure/repositories';
import { createAccessControllers } from '../../src/modules/access/presentation/controllers';
import { SequelizePermissionRepository, SequelizeRolePermissionRepository, SequelizeRoleRepository, SequelizeUserRepository, SequelizeUserRoleAssignmentRepository } from '../../src/modules/access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../src/modules/tenancy/infrastructure/repositories';
import { createTenancyControllers } from '../../src/modules/tenancy/presentation/controllers';
import * as tenancyModels from '../../src/modules/tenancy/infrastructure/models';
import { AppConfig } from '../../src/config/app.config';
import { RequestContext } from '../../src/shared/http/request-context';

function createTestConfig(): AppConfig {
  return {
    serviceName: 'restaurant-api',
    serviceVersion: '1.0.0',
    environment: 'test',
    host: '127.0.0.1',
    port: 3000,
    apiPrefix: '/api',
    apiVersion: 'v1',
    corsOrigin: ['http://localhost:4200'],
    corsCredentials: true,
    jsonBodyLimit: '1mb',
    swaggerEnabled: false,
    logLevel: 'silent',
    auth: {
      passwordSaltRounds: 12,
      accessSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      refreshSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      accessTokenExpiresIn: '15m',
      refreshTokenExpiresIn: '30d',
    },
    database: {
      enabled: false,
      poolMax: 5,
      idleTimeoutMillis: 1000,
      connectionTimeoutMillis: 1000,
    },
  };
}

function createDatabaseManager(): any {
  return {
    connect: jest.fn().mockReturnValue({}),
  };
}

function createResponse(): Response & { statusCode?: number; body?: unknown } {
  const response: any = {
    statusCode: 200,
    body: undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return response as unknown as Response & { statusCode?: number; body?: unknown };
}

function createRequest(overrides: Omit<Partial<Request>, 'context'> & { context?: Partial<RequestContext> } = {}): Request {
  const { context, ...requestOverrides } = overrides;
  const request = {
    body: {},
    params: {},
    query: {},
    ip: '127.0.0.1',
    requestId: 'request-1',
    header: jest.fn((name: string) => (name.toLowerCase() === 'user-agent' ? 'jest-agent' : null)),
    app: {
      get: jest.fn().mockReturnValue({ warn: jest.fn() }),
    },
    ...requestOverrides,
    context: { requestId: 'request-1', organizationId: 'org-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', authenticatedUserId: 'user-1', sessionId: 'session-1', ...context, correlationId: context?.correlationId ?? context?.requestId ?? 'request-1' },
  };
  return request as unknown as Request;
}

function auditCreateSpy() {
  return jest.spyOn(SequelizeAuditLogRepository.prototype, 'create').mockResolvedValue({ id: 'audit-1' } as any);
}

describe('audit event coverage', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('emits the authentication audit events through the auth controller flow', async () => {
    const auditInputs: any[] = [];
    const user = {
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.com',
      firstName: 'Test',
      lastName: 'User',
      displayName: null,
      phone: null,
      status: 'ACTIVE',
    };

    await jest.isolateModulesAsync(async () => {
      jest.doMock('../../src/modules/audit/infrastructure/repositories', () => ({
        SequelizeAuditLogRepository: class {
          async create(input: any) {
            auditInputs.push(input);
            return { id: 'audit-1' };
          }
          async findById() {
            return null;
          }
          async list() {
            return { data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } };
          }
        },
      }));
      jest.doMock('../../src/modules/auth/infrastructure/repositories', () => ({
        SequelizeAuthUserRepository: class {
          async findByEmailForAuth() {
            return user;
          }
          async findByIdForAuth() {
            return user;
          }
          async updatePasswordHash() {
            return undefined;
          }
        },
        SequelizeSessionRepository: class {
          async create() {
            return { id: 'session-login', userId: 'user-1', organizationId: 'org-1', refreshTokenHash: 'hash', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) };
          }
          async findByRefreshTokenHash() {
            return { id: 'session-refresh', userId: 'user-1', organizationId: 'org-1', refreshTokenHash: 'hash', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) };
          }
          async updateRefreshTokenHash() {
            return { id: 'session-refresh', userId: 'user-1', organizationId: 'org-1', refreshTokenHash: 'new-hash', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) };
          }
          async markUsed() {
            return undefined;
          }
          async revoke() {
            return undefined;
          }
          async revokeAllForUser() {
            return 1;
          }
        },
      }));
      jest.doMock('../../src/modules/auth/application/use-cases', () => ({
        createAuthUseCases: () => ({
          login: async (input: any) => {
            if (input.password !== 'StrongPass123!') {
              throw new Error('invalid credentials');
            }
            return { accessToken: 'access-token', refreshToken: 'refresh-token', tokenType: 'Bearer', expiresIn: 900, sessionId: 'session-login', user };
          },
          refresh: async () => ({ accessToken: 'access-token-2', refreshToken: 'refresh-token-2', tokenType: 'Bearer', expiresIn: 900, sessionId: 'session-refresh', user }),
          logout: async () => undefined,
          me: async () => user,
          changePassword: async () => undefined,
          revokeAllSessions: async () => 1,
        }),
      }));

      const { createAuthControllers } = await import('../../src/modules/auth/presentation/controllers');
      const controllers = createAuthControllers(createDatabaseManager(), createTestConfig());

      await controllers.login(createRequest({ body: { email: 'USER@example.com', password: 'StrongPass123!' }, requestId: 'login-request', context: { ...createRequest().context, requestId: 'login-request' } }) as Request, createResponse(), jest.fn());
      await controllers.login(createRequest({ body: { email: 'user@example.com', password: 'WrongPass123!' }, requestId: 'login-failed-request', context: { ...createRequest().context, requestId: 'login-failed-request' } }) as Request, createResponse(), jest.fn());
      await controllers.refresh(createRequest({ body: { refreshToken: 'refresh-token' }, requestId: 'refresh-request', context: { ...createRequest().context, requestId: 'refresh-request' } }) as Request, createResponse(), jest.fn());
      await controllers.logout(createRequest({ requestId: 'logout-request', context: { ...createRequest().context, requestId: 'logout-request' } }) as Request, createResponse(), jest.fn());
      await controllers.changePassword(createRequest({ body: { currentPassword: 'StrongPass123!', newPassword: 'EvenStronger123!' }, requestId: 'password-request', context: { ...createRequest().context, requestId: 'password-request' } }) as Request, createResponse(), jest.fn());
    });

    expect(auditInputs).toHaveLength(5);
    expect(auditInputs[0]).toEqual(expect.objectContaining({ action: 'LOGIN', domain: 'AUTH', status: 'SUCCESS', actorUserId: 'user-1', sessionId: 'session-login', requestId: 'login-request', resourceType: 'SESSION', resourceId: 'session-login', metadata: { loginIdentifier: 'user@example.com' } }));
    expect(auditInputs[0].metadata).not.toHaveProperty('password');
    expect(auditInputs[0].metadata).not.toHaveProperty('accessToken');
    expect(auditInputs[0].metadata).not.toHaveProperty('refreshToken');
    expect(auditInputs[1]).toEqual(expect.objectContaining({ action: 'LOGIN_FAILED', domain: 'AUTH', status: 'FAILURE', actorType: 'ANONYMOUS', requestId: 'login-failed-request', metadata: { loginIdentifier: 'user@example.com' } }));
    expect(auditInputs[2]).toEqual(expect.objectContaining({ action: 'TOKEN_REFRESHED', domain: 'AUTH', status: 'SUCCESS', actorUserId: 'user-1', sessionId: 'session-refresh', requestId: 'refresh-request' }));
    expect(auditInputs[3]).toEqual(expect.objectContaining({ action: 'LOGOUT', domain: 'AUTH', status: 'SUCCESS', actorUserId: 'user-1', sessionId: 'session-1', requestId: 'logout-request', resourceType: 'SESSION', resourceId: 'session-1' }));
    expect(auditInputs[4]).toEqual(expect.objectContaining({ action: 'PASSWORD_CHANGED', domain: 'AUTH', status: 'SUCCESS', actorUserId: 'user-1', sessionId: 'session-1', requestId: 'password-request', resourceType: 'USER', resourceId: 'user-1' }));
  });

  it('emits access-control audit events through the access controller flow', async () => {
    const config = createTestConfig();
    const auditSpy = auditCreateSpy();

    jest.spyOn(accessUseCasesModule, 'createUserUseCases').mockReturnValue({
      create: async (input: any) => ({ id: 'user-2', organizationId: input.organizationId, email: 'new@example.com', firstName: 'New', lastName: 'User', displayName: null, phone: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      get: async () => ({ id: 'user-2', organizationId: 'org-1', email: 'updated@example.com', firstName: 'Updated', lastName: 'User', displayName: null, phone: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      list: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }),
      update: async () => ({ id: 'user-2', organizationId: 'org-1', email: 'updated@example.com', firstName: 'Updated', lastName: 'User', displayName: null, phone: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
    } as any);
    jest.spyOn(accessUseCasesModule, 'createRoleUseCases').mockReturnValue({
      create: async () => ({ id: 'role-2', organizationId: 'org-1', name: 'Role Two', code: 'role-two', description: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      get: async () => ({ id: 'role-2', organizationId: 'org-1', name: 'Role Two', code: 'role-two', description: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      list: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }),
      update: async () => ({ id: 'role-2', organizationId: 'org-1', name: 'Role Two Updated', code: 'role-two-updated', description: null, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
    } as any);
    jest.spyOn(accessUseCasesModule, 'createPermissionUseCases').mockReturnValue({
      get: async () => ({ id: 'perm-1', code: 'users.read.organization', name: 'Read users', description: null, domain: 'users', action: 'READ', scope: 'ORGANIZATION', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      list: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }),
    } as any);
    jest.spyOn(accessUseCasesModule, 'createRolePermissionUseCases').mockReturnValue({
      list: async () => [],
      assign: async () => ({ id: 'role-permission-1', roleId: 'role-2', permissionId: 'perm-1', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      remove: async () => undefined,
    } as any);
    jest.spyOn(accessUseCasesModule, 'createUserRoleUseCases').mockReturnValue({
      list: async () => [],
      assign: async () => ({ id: 'user-role-1', userId: 'user-2', roleId: 'role-2', scopeType: 'ORGANIZATION', scopeId: 'org-1', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      remove: async () => undefined,
    } as any);

    jest.spyOn(SequelizeUserRepository.prototype, 'create').mockResolvedValue({
      id: 'user-2',
      organizationId: 'org-1',
      email: 'new@example.com',
      firstName: 'New',
      lastName: 'User',
      displayName: null,
      phone: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeUserRepository.prototype, 'update').mockResolvedValue({
      id: 'user-2',
      organizationId: 'org-1',
      email: 'updated@example.com',
      firstName: 'Updated',
      lastName: 'User',
      displayName: null,
      phone: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeUserRepository.prototype, 'findById').mockResolvedValue({
      id: 'user-2',
      organizationId: 'org-1',
      email: 'updated@example.com',
      firstName: 'Updated',
      lastName: 'User',
      displayName: null,
      phone: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeUserRepository.prototype, 'findByEmail').mockResolvedValue(null as any);
    jest.spyOn(SequelizeRoleRepository.prototype, 'create').mockResolvedValue({
      id: 'role-2',
      organizationId: 'org-1',
      name: 'Role Two',
      code: 'role-two',
      description: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeRoleRepository.prototype, 'update').mockResolvedValue({
      id: 'role-2',
      organizationId: 'org-1',
      name: 'Role Two Updated',
      code: 'role-two-updated',
      description: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeRoleRepository.prototype, 'findById').mockImplementation(async (id: string) => ({
      id,
      organizationId: 'org-1',
      name: 'Role Two',
      code: 'role-two',
      description: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any));
    jest.spyOn(SequelizeRoleRepository.prototype, 'findByCode').mockResolvedValue(null as any);
    jest.spyOn(SequelizePermissionRepository.prototype, 'findById').mockResolvedValue({
      id: 'perm-1',
      code: 'users.read.organization',
      name: 'Read users',
      description: null,
      domain: 'users',
      action: 'READ',
      scope: 'ORGANIZATION',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeRolePermissionRepository.prototype, 'findByRoleAndPermission').mockResolvedValue(null);
    jest.spyOn(SequelizeRolePermissionRepository.prototype, 'assign').mockResolvedValue({
      id: 'role-permission-1',
      roleId: 'role-2',
      permissionId: 'perm-1',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeRolePermissionRepository.prototype, 'remove').mockResolvedValue(undefined as any);
    jest.spyOn(SequelizeUserRoleAssignmentRepository.prototype, 'findDuplicate').mockResolvedValue(null);
    jest.spyOn(SequelizeUserRoleAssignmentRepository.prototype, 'assign').mockResolvedValue({
      id: 'user-role-1',
      userId: 'user-2',
      roleId: 'role-2',
      scopeType: 'ORGANIZATION',
      scopeId: 'org-1',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeUserRoleAssignmentRepository.prototype, 'remove').mockResolvedValue(undefined as any);
    jest.spyOn(SequelizeAuthUserRepository.prototype, 'findByIdForAuth').mockResolvedValue({
      id: 'user-1',
      organizationId: 'org-1',
      email: 'admin@example.com',
      firstName: 'Admin',
      lastName: 'User',
      displayName: null,
      phone: null,
      status: 'ACTIVE',
      passwordHash: null,
    });
    jest.spyOn(SequelizeUserRoleAssignmentRepository.prototype, 'listByUser').mockResolvedValue([{
      assignment: { id: 'admin-assignment', userId: 'user-1', roleId: 'admin-role', scopeType: 'ORGANIZATION', scopeId: 'org-1', createdAt: new Date(), updatedAt: new Date(), deletedAt: null },
      role: { id: 'admin-role', organizationId: 'org-1', name: 'Admin', code: 'admin', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null },
    }]);
    jest.spyOn(SequelizeRolePermissionRepository.prototype, 'listByRole').mockResolvedValue([{
      assignment: { id: 'admin-permission-assignment', roleId: 'admin-role', permissionId: 'perm-1', createdAt: new Date(), updatedAt: new Date(), deletedAt: null },
      permission: {
        id: 'perm-1',
        code: 'users.read.organization',
        name: 'Read users',
        description: null,
        domain: 'users',
        action: 'READ',
        scope: 'ORGANIZATION',
        status: 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
    }]);
    jest.spyOn(SequelizeAuthUserRepository.prototype, 'updatePasswordHash').mockResolvedValue();
    jest.spyOn(SequelizeOrganizationRepository.prototype, 'findById').mockResolvedValue({ id: 'org-1', name: 'Org One', code: 'org-one', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null } as any);
    jest.spyOn(SequelizeWorkspaceRepository.prototype, 'findById').mockResolvedValue({ id: 'workspace-1', organizationId: 'org-1', name: 'Workspace One', code: 'workspace-one', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null } as any);
    jest.spyOn(SequelizeRestaurantRepository.prototype, 'findById').mockResolvedValue({ id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant One', code: 'restaurant-one', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US', createdAt: new Date(), updatedAt: new Date(), deletedAt: null } as any);
    jest.spyOn(SequelizeOutletRepository.prototype, 'findById').mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1', name: 'Outlet One', code: 'outlet-one', addressLine1: '1 Main St', addressLine2: null, city: 'City', state: null, country: 'IN', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', createdAt: new Date(), updatedAt: new Date(), deletedAt: null } as any);

    const controllers = createAccessControllers(createDatabaseManager(), config);

    const createUserResponse = createResponse();
    await controllers.createUser(createRequest({
      body: { organizationId: 'org-1', email: 'NEW@example.com', firstName: 'New', lastName: 'User', password: 'StrongPass123!' },
      requestId: 'create-user-request',
    }) as Request, createUserResponse, jest.fn());

    const updateUserResponse = createResponse();
    await controllers.updateUser(createRequest({ body: { firstName: 'Updated' }, params: { id: 'user-2' }, requestId: 'update-user-request' }) as Request, updateUserResponse, jest.fn());

    const createRoleResponse = createResponse();
    await controllers.createRole(createRequest({ body: { organizationId: 'org-1', name: 'Role Two', code: 'role-two' }, requestId: 'create-role-request' }) as Request, createRoleResponse, jest.fn());

    const updateRoleResponse = createResponse();
    await controllers.updateRole(createRequest({ body: { name: 'Role Two Updated' }, params: { id: 'role-2' }, requestId: 'update-role-request' }) as Request, updateRoleResponse, jest.fn());

    const assignPermissionResponse = createResponse();
    await controllers.assignRolePermission(createRequest({ body: { permissionId: 'perm-1' }, params: { id: 'role-2' }, requestId: 'assign-permission-request' }) as Request, assignPermissionResponse, jest.fn());

    const removePermissionResponse = createResponse();
    await controllers.removeRolePermission(createRequest({ params: { id: 'role-2', permissionId: 'perm-1' }, requestId: 'remove-permission-request' }) as Request, removePermissionResponse, jest.fn());

    const assignUserRoleResponse = createResponse();
    await controllers.assignUserRole(createRequest({
      body: { roleId: 'role-2', scopeType: 'ORGANIZATION', scopeId: 'org-1' },
      params: { id: 'user-2' },
      requestId: 'assign-user-role-request',
    }) as Request, assignUserRoleResponse, jest.fn());

    const removeUserRoleResponse = createResponse();
    await controllers.removeUserRole(createRequest({
      body: { roleId: 'role-2', scopeType: 'ORGANIZATION', scopeId: 'org-1' },
      params: { id: 'user-2', roleId: 'role-2' },
      requestId: 'remove-user-role-request',
    }) as Request, removeUserRoleResponse, jest.fn());

    const calls = auditSpy.mock.calls.map(([input]) => input as any);
    expect(calls).toHaveLength(8);

    expect(calls[0]).toEqual(expect.objectContaining({ action: 'CREATE', domain: 'ACCESS', status: 'SUCCESS', organizationId: 'org-1', resourceType: 'USER', resourceId: 'user-2' }));
    expect(calls[1]).toEqual(expect.objectContaining({ action: 'UPDATE', domain: 'ACCESS', status: 'SUCCESS', organizationId: 'org-1', resourceType: 'USER', resourceId: 'user-2' }));
    expect(calls[2]).toEqual(expect.objectContaining({ action: 'CREATE', domain: 'ACCESS', status: 'SUCCESS', organizationId: 'org-1', resourceType: 'ROLE', resourceId: 'role-2' }));
    expect(calls[3]).toEqual(expect.objectContaining({ action: 'UPDATE', domain: 'ACCESS', status: 'SUCCESS', organizationId: 'org-1', resourceType: 'ROLE', resourceId: 'role-2' }));
    expect(calls[4]).toEqual(expect.objectContaining({ action: 'PERMISSION_GRANTED', domain: 'ACCESS', status: 'SUCCESS', organizationId: 'org-1', resourceType: 'ROLE_PERMISSION', resourceId: 'role-permission-1' }));
    expect(calls[5]).toEqual(expect.objectContaining({ action: 'PERMISSION_REVOKED', domain: 'ACCESS', status: 'SUCCESS', organizationId: 'org-1', resourceType: 'ROLE_PERMISSION' }));
    expect(calls[6]).toEqual(expect.objectContaining({ action: 'ROLE_ASSIGNED', domain: 'ACCESS', status: 'SUCCESS', organizationId: 'org-1', resourceType: 'USER_ROLE_ASSIGNMENT', resourceId: 'user-role-1' }));
    expect(calls[7]).toEqual(expect.objectContaining({ action: 'ROLE_REMOVED', domain: 'ACCESS', status: 'SUCCESS', organizationId: 'org-1', resourceType: 'USER_ROLE_ASSIGNMENT' }));
  });

  it('does not emit a misleading success audit event on a cross-tenant access-control rejection', async () => {
    const config = createTestConfig();
    const auditSpy = auditCreateSpy();

    jest.spyOn(SequelizeUserRepository.prototype, 'create').mockResolvedValue({
      id: 'user-3',
      organizationId: 'org-2',
      email: 'cross@example.com',
      firstName: 'Cross',
      lastName: 'Tenant',
      displayName: null,
      phone: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeAuthUserRepository.prototype, 'updatePasswordHash').mockResolvedValue();

    const controllers = createAccessControllers(createDatabaseManager(), config);
    const next = jest.fn();

    await controllers.createUser(createRequest({
      body: { organizationId: 'org-2', email: 'cross@example.com', firstName: 'Cross', lastName: 'Tenant', password: 'StrongPass123!' },
      requestId: 'cross-tenant-request',
    }) as Request, createResponse(), next);

    expect(next).toHaveBeenCalled();
    expect(auditSpy).not.toHaveBeenCalled();
  });

  it('emits the tenancy audit events through the tenancy controller flow', async () => {
    const config = createTestConfig();
    const auditSpy = auditCreateSpy();
    jest.spyOn(tenancyModels, 'initTenancyModels').mockImplementation(() => undefined);

    jest.spyOn(tenancyUseCasesModule, 'createOrganizationUseCases').mockReturnValue({
      create: async () => ({ id: 'org-2', name: 'Org Two', code: 'org-two', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      get: async () => ({ id: 'org-2', name: 'Org Two', code: 'org-two', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      list: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }),
      update: async () => ({ id: 'org-2', name: 'Org Two Updated', code: 'org-two-updated', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
    } as any);
    jest.spyOn(tenancyUseCasesModule, 'createWorkspaceUseCases').mockReturnValue({
      create: async () => ({ id: 'workspace-2', organizationId: 'org-2', name: 'Workspace Two', code: 'workspace-two', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      get: async () => ({ id: 'workspace-2', organizationId: 'org-2', name: 'Workspace Two', code: 'workspace-two', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      list: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }),
      update: async () => ({ id: 'workspace-2', organizationId: 'org-2', name: 'Workspace Two Updated', code: 'workspace-two-updated', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
    } as any);
    jest.spyOn(tenancyUseCasesModule, 'createRestaurantUseCases').mockReturnValue({
      create: async () => ({ id: 'restaurant-2', workspaceId: 'workspace-2', name: 'Restaurant Two', code: 'restaurant-two', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      get: async () => ({ id: 'restaurant-2', workspaceId: 'workspace-2', name: 'Restaurant Two', code: 'restaurant-two', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      list: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }),
      update: async () => ({ id: 'restaurant-2', workspaceId: 'workspace-2', name: 'Restaurant Two Updated', code: 'restaurant-two-updated', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
    } as any);
    jest.spyOn(tenancyUseCasesModule, 'createOutletUseCases').mockReturnValue({
      create: async () => ({ id: 'outlet-2', restaurantId: 'restaurant-2', name: 'Outlet Two', code: 'outlet-two', addressLine1: '1 Main St', addressLine2: null, city: 'City', state: null, country: 'IN', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      get: async () => ({ id: 'outlet-2', restaurantId: 'restaurant-2', name: 'Outlet Two', code: 'outlet-two', addressLine1: '1 Main St', addressLine2: null, city: 'City', state: null, country: 'IN', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
      list: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }),
      update: async () => ({ id: 'outlet-2', restaurantId: 'restaurant-2', name: 'Outlet Two Updated', code: 'outlet-two-updated', addressLine1: '1 Main St', addressLine2: null, city: 'City', state: null, country: 'IN', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }),
    } as any);

    jest.spyOn(SequelizeOrganizationRepository.prototype, 'create').mockResolvedValue({
      id: 'org-2',
      name: 'Org Two',
      code: 'org-two',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeOrganizationRepository.prototype, 'findById').mockResolvedValue({
      id: 'org-2',
      name: 'Org Two',
      code: 'org-two',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeOrganizationRepository.prototype, 'update').mockResolvedValue({
      id: 'org-2',
      name: 'Org Two Updated',
      code: 'org-two-updated',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);

    jest.spyOn(SequelizeWorkspaceRepository.prototype, 'create').mockResolvedValue({
      id: 'workspace-2',
      organizationId: 'org-2',
      name: 'Workspace Two',
      code: 'workspace-two',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeWorkspaceRepository.prototype, 'findById').mockResolvedValue({
      id: 'workspace-2',
      organizationId: 'org-2',
      name: 'Workspace Two',
      code: 'workspace-two',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeWorkspaceRepository.prototype, 'update').mockResolvedValue({
      id: 'workspace-2',
      organizationId: 'org-2',
      name: 'Workspace Two Updated',
      code: 'workspace-two-updated',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);

    jest.spyOn(SequelizeRestaurantRepository.prototype, 'create').mockResolvedValue({
      id: 'restaurant-2',
      workspaceId: 'workspace-2',
      name: 'Restaurant Two',
      code: 'restaurant-two',
      legalName: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeRestaurantRepository.prototype, 'findById').mockResolvedValue({
      id: 'restaurant-2',
      workspaceId: 'workspace-2',
      name: 'Restaurant Two',
      code: 'restaurant-two',
      legalName: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeRestaurantRepository.prototype, 'update').mockResolvedValue({
      id: 'restaurant-2',
      workspaceId: 'workspace-2',
      name: 'Restaurant Two Updated',
      code: 'restaurant-two-updated',
      legalName: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      locale: 'en-US',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);

    jest.spyOn(SequelizeOutletRepository.prototype, 'create').mockResolvedValue({
      id: 'outlet-2',
      restaurantId: 'restaurant-2',
      name: 'Outlet Two',
      code: 'outlet-two',
      addressLine1: '1 Main St',
      addressLine2: null,
      city: 'City',
      state: null,
      country: 'IN',
      postalCode: null,
      phone: null,
      email: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeOutletRepository.prototype, 'findById').mockResolvedValue({
      id: 'outlet-2',
      restaurantId: 'restaurant-2',
      name: 'Outlet Two',
      code: 'outlet-two',
      addressLine1: '1 Main St',
      addressLine2: null,
      city: 'City',
      state: null,
      country: 'IN',
      postalCode: null,
      phone: null,
      email: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeOutletRepository.prototype, 'update').mockResolvedValue({
      id: 'outlet-2',
      restaurantId: 'restaurant-2',
      name: 'Outlet Two Updated',
      code: 'outlet-two-updated',
      addressLine1: '1 Main St',
      addressLine2: null,
      city: 'City',
      state: null,
      country: 'IN',
      postalCode: null,
      phone: null,
      email: null,
      status: 'ACTIVE',
      timezone: 'UTC',
      currency: 'USD',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);

    const controllers = createTenancyControllers(createDatabaseManager(), config);

    await controllers.createOrganization(createRequest({ body: { name: 'Org Two', code: 'org-two' }, requestId: 'org-create-request' }) as Request, createResponse(), jest.fn());
    await controllers.updateOrganization(createRequest({ params: { id: 'org-2' }, body: { name: 'Org Two Updated' }, requestId: 'org-update-request' }) as Request, createResponse(), jest.fn());
    await controllers.createWorkspace(createRequest({ body: { organizationId: 'org-2', name: 'Workspace Two', code: 'workspace-two' }, requestId: 'workspace-create-request', context: { requestId: 'request-1', organizationId: 'org-2', authenticatedUserId: 'user-1', sessionId: 'session-1' } }) as Request, createResponse(), jest.fn());
    await controllers.updateWorkspace(createRequest({ params: { id: 'workspace-2' }, body: { name: 'Workspace Two Updated' }, requestId: 'workspace-update-request' }) as Request, createResponse(), jest.fn());
    await controllers.createRestaurant(createRequest({ body: { workspaceId: 'workspace-2', name: 'Restaurant Two', code: 'restaurant-two', timezone: 'UTC', currency: 'USD', locale: 'en-US' }, requestId: 'restaurant-create-request', context: { requestId: 'request-1', organizationId: 'org-2', workspaceId: 'workspace-2', authenticatedUserId: 'user-1', sessionId: 'session-1' } }) as Request, createResponse(), jest.fn());
    await controllers.updateRestaurant(createRequest({ params: { id: 'restaurant-2' }, body: { name: 'Restaurant Two Updated' }, requestId: 'restaurant-update-request' }) as Request, createResponse(), jest.fn());
    await controllers.createOutlet(createRequest({ body: { restaurantId: 'restaurant-2', name: 'Outlet Two', code: 'outlet-two', addressLine1: '1 Main St', city: 'City', country: 'IN', timezone: 'UTC', currency: 'USD' }, requestId: 'outlet-create-request', context: { requestId: 'request-1', organizationId: 'org-2', workspaceId: 'workspace-2', restaurantId: 'restaurant-2', authenticatedUserId: 'user-1', sessionId: 'session-1' } }) as Request, createResponse(), jest.fn());
    await controllers.updateOutlet(createRequest({ params: { id: 'outlet-2' }, body: { name: 'Outlet Two Updated' }, requestId: 'outlet-update-request' }) as Request, createResponse(), jest.fn());

    const calls = auditSpy.mock.calls.map(([input]) => input as any);
    expect(calls).toHaveLength(8);
    expect(calls[0]).toEqual(expect.objectContaining({ action: 'CREATE', domain: 'TENANCY', status: 'SUCCESS', organizationId: 'org-2', resourceType: 'ORGANIZATION', resourceId: 'org-2' }));
    expect(calls[1]).toEqual(expect.objectContaining({ action: 'UPDATE', domain: 'TENANCY', status: 'SUCCESS', organizationId: 'org-2', resourceType: 'ORGANIZATION', resourceId: 'org-2' }));
    expect(calls[2]).toEqual(expect.objectContaining({ action: 'CREATE', domain: 'TENANCY', status: 'SUCCESS', organizationId: 'org-2', workspaceId: 'workspace-2', resourceType: 'WORKSPACE', resourceId: 'workspace-2' }));
    expect(calls[3]).toEqual(expect.objectContaining({ action: 'UPDATE', domain: 'TENANCY', status: 'SUCCESS', organizationId: 'org-2', workspaceId: 'workspace-2', resourceType: 'WORKSPACE', resourceId: 'workspace-2' }));
    expect(calls[4]).toEqual(expect.objectContaining({ action: 'CREATE', domain: 'TENANCY', status: 'SUCCESS', organizationId: 'org-2', workspaceId: 'workspace-2', restaurantId: 'restaurant-2', resourceType: 'RESTAURANT', resourceId: 'restaurant-2' }));
    expect(calls[5]).toEqual(expect.objectContaining({ action: 'UPDATE', domain: 'TENANCY', status: 'SUCCESS', organizationId: 'org-2', workspaceId: 'workspace-2', restaurantId: 'restaurant-2', resourceType: 'RESTAURANT', resourceId: 'restaurant-2' }));
    expect(calls[6]).toEqual(expect.objectContaining({ action: 'CREATE', domain: 'TENANCY', status: 'SUCCESS', organizationId: 'org-2', workspaceId: 'workspace-2', restaurantId: 'restaurant-2', outletId: 'outlet-2', resourceType: 'OUTLET', resourceId: 'outlet-2' }));
    expect(calls[7]).toEqual(expect.objectContaining({ action: 'UPDATE', domain: 'TENANCY', status: 'SUCCESS', organizationId: 'org-2', workspaceId: 'workspace-2', restaurantId: 'restaurant-2', outletId: 'outlet-2', resourceType: 'OUTLET', resourceId: 'outlet-2' }));
  });

  it('rejects a cross-tenant tenancy write without emitting a misleading success audit event', async () => {
    const config = createTestConfig();
    const auditSpy = auditCreateSpy();
    jest.spyOn(tenancyModels, 'initTenancyModels').mockImplementation(() => undefined);

    jest.spyOn(SequelizeOrganizationRepository.prototype, 'create').mockResolvedValue({
      id: 'org-2',
      name: 'Org Two',
      code: 'org-two',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    } as any);
    jest.spyOn(SequelizeOrganizationRepository.prototype, 'findById').mockResolvedValue({ id: 'org-2', name: 'Org Two', code: 'org-two', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null } as any);

    const controllers = createTenancyControllers(createDatabaseManager(), config);
    const next = jest.fn();

    await controllers.createWorkspace(createRequest({ body: { organizationId: 'org-2', name: 'Workspace Two', code: 'workspace-two' }, requestId: 'workspace-cross-tenant-request' }) as Request, createResponse(), next);

    expect(next).toHaveBeenCalled();
    expect(auditSpy).not.toHaveBeenCalled();
  });
});
