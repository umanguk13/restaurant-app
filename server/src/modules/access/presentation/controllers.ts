import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../../shared/errors/app-error';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppConfig } from '../../../config/app.config';
import { OrganizationRepository, OutletRepository, RestaurantRepository, WorkspaceRepository } from '../../tenancy/domain/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createPermissionUseCases, createRolePermissionUseCases, createRoleUseCases, createUserRoleUseCases, createUserUseCases } from '../application/use-cases';
import { OwnershipScope, Permission, PermissionListQuery, RolePermissionCreateInput, UserRoleAssignmentCreateInput } from '../domain/entities';
import { SequelizePermissionRepository, SequelizeRolePermissionRepository, SequelizeRoleRepository, SequelizeUserRepository, SequelizeUserRoleAssignmentRepository } from '../infrastructure/repositories';
import { createPasswordHasher } from '../../auth/infrastructure/password-hasher';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { SequelizeSessionRepository } from '../../auth/infrastructure/repositories';
import { createAuthorizationService } from '../../authorization/application/use-cases';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';

type AuditControllerEvent = {
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'ROLE_ASSIGNED' | 'ROLE_REMOVED' | 'PERMISSION_GRANTED' | 'PERMISSION_REVOKED';
  domain: 'ACCESS';
  status: 'SUCCESS' | 'FAILURE';
  organizationId: string;
  actorType: 'USER' | 'SYSTEM' | 'ANONYMOUS';
  actorUserId?: string | null;
  sessionId?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  scopeType?: OwnershipScope;
  scopeId?: string;
  workspaceId?: string | null;
  restaurantId?: string | null;
  outletId?: string | null;
  metadata?: Record<string, unknown> | null;
  beforeState?: unknown;
  afterState?: unknown;
};

function toQueryNumber(value: unknown): number | undefined {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof value === 'number') return value;
  return undefined;
}

function createTenancyRepositories(): {
  organizations: OrganizationRepository;
  workspaces: WorkspaceRepository;
  restaurants: RestaurantRepository;
  outlets: OutletRepository;
} {
  return {
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
}

function resolveScopeFromContext(req: Request): Pick<UserRoleAssignmentCreateInput, 'scopeType' | 'scopeId'> | null {
  if (req.context?.outletId) return { scopeType: 'OUTLET', scopeId: req.context.outletId };
  if (req.context?.restaurantId) return { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId };
  if (req.context?.workspaceId) return { scopeType: 'WORKSPACE', scopeId: req.context.workspaceId };
  if (req.context?.organizationId) return { scopeType: 'ORGANIZATION', scopeId: req.context.organizationId };
  return null;
}

function resolveScope(req: Request, body: Partial<UserRoleAssignmentCreateInput>): Pick<UserRoleAssignmentCreateInput, 'scopeType' | 'scopeId'> {
  const providedScopeType = body.scopeType;
  const providedScopeId = body.scopeId;
  if (providedScopeType && providedScopeId) {
    return { scopeType: providedScopeType, scopeId: providedScopeId };
  }

  const fromContext = resolveScopeFromContext(req);
  if (fromContext) return fromContext;

  throw new AppError('VALIDATION_ERROR', 'Scope is required.', 400, { scopeType: ['Scope is required.'] });
}

function createAccessRepositories() {
  return {
    users: new SequelizeUserRepository(),
    roles: new SequelizeRoleRepository(),
    permissions: new SequelizePermissionRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    userRoleAssignments: new SequelizeUserRoleAssignmentRepository(),
  };
}

export function createAccessControllers(databaseManager: DatabaseManager, config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) {
    throw new AppError('DATABASE_ERROR', 'Access control module requires a configured database.', 503);
  }
  const tenancy = createTenancyRepositories();
  const repositories = createAccessRepositories();
  const passwordHasher = createPasswordHasher(config.auth.passwordSaltRounds);
  const credentialUsers = new SequelizeAuthUserRepository();
  const sessions = new SequelizeSessionRepository();
  const auditService = createAuditService(new SequelizeAuditLogRepository());
  const authorization = createAuthorizationService({
    users: credentialUsers,
    assignments: repositories.userRoleAssignments,
    rolePermissions: repositories.rolePermissions,
    organizations: tenancy.organizations,
    workspaces: tenancy.workspaces,
    restaurants: tenancy.restaurants,
    outlets: tenancy.outlets,
  });

  const users = createUserUseCases(repositories.users, tenancy.organizations);
  const roles = createRoleUseCases(repositories.roles, tenancy.organizations);
  const permissions = createPermissionUseCases(repositories.permissions);
  const rolePermissions = createRolePermissionUseCases(repositories.roles, repositories.permissions, repositories.rolePermissions);
  const userRoles = createUserRoleUseCases(repositories.users, repositories.roles, repositories.userRoleAssignments, tenancy.organizations, tenancy.workspaces, tenancy.restaurants, tenancy.outlets);

  async function recordAudit(req: Request, event: AuditControllerEvent): Promise<void> {
    try {
      await auditService.record({
        ...event,
        requestId: req.context?.requestId ?? req.requestId ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent') ?? null,
        scopeType: event.scopeType ?? 'ORGANIZATION',
        scopeId: event.scopeId ?? event.organizationId,
        workspaceId: event.workspaceId ?? null,
        restaurantId: event.restaurantId ?? null,
        outletId: event.outletId ?? null,
      });
    } catch (error) {
      const logger = req.app.get('logger') as { warn?: (...args: unknown[]) => void } | undefined;
      logger?.warn?.({ err: error, requestId: req.requestId }, 'audit record failed');
    }
  }

  function scopeRefForPermission(req: Request, requestedScope?: { scopeType: OwnershipScope; scopeId: string }) {
    if (requestedScope) return requestedScope;
    if (!req.context?.organizationId) {
      throw new AppError('INVALID_AUTHORIZATION_SCOPE', 'Organization context is required.', 400);
    }
    return { scopeType: 'ORGANIZATION' as const, scopeId: req.context.organizationId };
  }

  async function assertPermissionDelegable(
    req: Request,
    permission: Permission,
    requestedScope?: { scopeType: OwnershipScope; scopeId: string },
  ): Promise<void> {
    if (!req.context?.authenticatedUserId || !req.context.organizationId || !req.context.sessionId) {
      throw new AppError('UNAUTHORIZED', 'Authentication is required.', 401);
    }
    const scope = scopeRefForPermission(req, requestedScope);
    const result = await authorization.can(
      {
        userId: req.context.authenticatedUserId,
        organizationId: req.context.organizationId,
        sessionId: req.context.sessionId,
        status: 'ACTIVE',
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      },
      { domain: permission.domain, action: permission.action, scope: permission.scope },
      scope,
    );
    if (!result.allowed) {
      throw new AppError('FORBIDDEN', 'You cannot delegate a permission you do not hold at this scope.', 403);
    }
  }

  async function assertRestaurantAssignmentNotSelfManaged(
    req: Request,
    targetUserId: string,
    scope: Pick<UserRoleAssignmentCreateInput, 'scopeType' | 'scopeId'>,
  ): Promise<void> {
    if (req.context?.authenticatedUserId !== targetUserId ||
        (scope.scopeType !== 'RESTAURANT' && scope.scopeType !== 'OUTLET')) {
      return;
    }
    if (!req.context.organizationId || !req.context.sessionId) {
      throw new AppError('UNAUTHORIZED', 'Authentication is required.', 401);
    }
    const assignedScope = await authorization.restaurantBoundScope({
      userId: targetUserId,
      organizationId: req.context.organizationId,
      sessionId: req.context.sessionId,
      status: 'ACTIVE',
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    if (assignedScope) {
      throw new AppError('FORBIDDEN', 'Users cannot manage their own restaurant assignment.', 403);
    }
  }

  async function isOrganizationAdministrator(userId: string, organizationId: string): Promise<boolean> {
    const result = await authorization.can(
      {
        userId,
        organizationId,
        sessionId: 'access-administration-check',
        status: 'ACTIVE',
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      },
      { domain: 'roles', action: 'UPDATE', scope: 'ORGANIZATION' },
      { scopeType: 'ORGANIZATION', scopeId: organizationId },
    );
    return result.allowed;
  }

  async function assertAnotherOrganizationAdministrator(organizationId: string, excludedUserId: string): Promise<void> {
    let page = 1;
    let totalPages = 1;
    while (page <= totalPages) {
      const usersPage = await users.list({ organizationId, status: 'ACTIVE', page, pageSize: 100 });
      totalPages = usersPage.pagination.totalPages;
      for (const candidate of usersPage.data) {
        if (candidate.id !== excludedUserId && await isOrganizationAdministrator(candidate.id, organizationId)) return;
      }
      page += 1;
    }
    throw new AppError('RESOURCE_CONFLICT', 'The last active organization administrator cannot be deactivated or unassigned.', 409);
  }

  return {
    listUsers: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (typeof req.query['organizationId'] === 'string' &&
            req.query['organizationId'] !== req.context?.organizationId) {
          throw new AppError('FORBIDDEN', 'Users can only be listed in the authenticated organization.', 403);
        }
        const restaurantId = typeof req.query['restaurantId'] === 'string' ? req.query['restaurantId'] : undefined;
        if (restaurantId) {
          const restaurant = await tenancy.restaurants.findById(restaurantId);
          const workspace = restaurant ? await tenancy.workspaces.findById(restaurant.workspaceId) : null;
          if (!restaurant || !workspace || workspace.organizationId !== req.context?.organizationId) {
            throw new AppError('FORBIDDEN', 'Users can only be listed for a restaurant in the authenticated organization.', 403);
          }
        }
        const data = await users.list({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          organizationId: req.context?.organizationId,
          restaurantId,
          email: typeof req.query['email'] === 'string' ? req.query['email'] : undefined,
          search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createUser: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.context?.organizationId || req.context.organizationId !== req.body.organizationId) {
          throw new AppError('VALIDATION_ERROR', 'Organization context mismatch', 400, { organizationId: ['Organization context mismatch'] });
        }
        const password = typeof req.body.password === 'string' && req.body.password.trim() ? req.body.password : null;
        const requestedStatus = req.body.status ?? (password ? 'ACTIVE' : 'INVITED');
        if (requestedStatus === 'ACTIVE' && !password) {
          throw new AppError('VALIDATION_ERROR', 'An active user must be created with a password.', 400, { password: ['Password is required for an active account'] });
        }
        const passwordHash = password ? await passwordHasher.hash(password) : undefined;
        const created = await users.create({
          ...req.body,
          status: requestedStatus,
          ...(passwordHash ? { initialPasswordHash: passwordHash } : {}),
        });
        await recordAudit(req, {
          action: 'CREATE',
          domain: 'ACCESS',
          status: 'SUCCESS',
          organizationId: created.organizationId,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'USER',
          resourceId: created.id,
          metadata: { email: created.email, status: created.status, invitationDelivered: false },
        });
        res.status(201).json(createMutationResponse(created, 'User created locally; no invitation email was sent.'));
      } catch (error) {
        next(error);
      }
    },
    getUser: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await users.get(req.params['id']);
        const roleAssignments = await userRoles.list(item.id);
        const scopes = new Map(
          roleAssignments.map(({ assignment }) => [
            `${assignment.scopeType}:${assignment.scopeId}`,
            { scopeType: assignment.scopeType, scopeId: assignment.scopeId },
          ]),
        );
        const effectivePermissions = await Promise.all(
          Array.from(scopes.values()).map(async (scope) => ({
            ...scope,
            capabilities: await authorization.capabilities({
              userId: item.id,
              organizationId: item.organizationId,
              sessionId: 'access-user-detail',
              status: 'ACTIVE',
              issuedAt: new Date(),
              expiresAt: new Date(Date.now() + 60_000),
            }, scope),
          })),
        );
        res.status(200).json(createSingleResponse({ ...item, roleAssignments, effectivePermissions }));
      } catch (error) {
        next(error);
      }
    },
    updateUser: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const current = await users.get(req.params['id']);
        if (req.body.status && req.body.status !== 'ACTIVE' &&
            req.context?.authenticatedUserId === current.id) {
          throw new AppError('RESOURCE_CONFLICT', 'You cannot deactivate your own account.', 409);
        }
        if (req.body.status === 'ACTIVE' && current.status !== 'ACTIVE') {
          const account = await credentialUsers.findByIdForAuth(current.id);
          if (!account?.passwordHash) {
            throw new AppError('RESOURCE_CONFLICT', 'The account cannot be activated until it has a password.', 409);
          }
        }
        if (req.body.status && req.body.status !== 'ACTIVE' &&
            current.status === 'ACTIVE' &&
            await isOrganizationAdministrator(current.id, current.organizationId)) {
          await assertAnotherOrganizationAdministrator(current.organizationId, current.id);
        }
        const updated = await users.update(req.params['id'], req.body);
        if (updated.status !== 'ACTIVE' && current.status === 'ACTIVE') {
          await sessions.revokeAllForUser(updated.id, 'account_deactivated', new Date());
        }
        await recordAudit(req, {
          action: 'UPDATE',
          domain: 'ACCESS',
          status: 'SUCCESS',
          organizationId: updated?.organizationId ?? req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000',
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'USER',
          resourceId: updated.id,
          beforeState: { status: current.status },
          afterState: { status: updated.status },
        });
        res.status(200).json(createMutationResponse(updated, 'User updated'));
      } catch (error) {
        next(error);
      }
    },
    listRoles: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (typeof req.query['organizationId'] === 'string' &&
            req.query['organizationId'] !== req.context?.organizationId) {
          throw new AppError('FORBIDDEN', 'Roles can only be listed in the authenticated organization.', 403);
        }
        const data = await roles.list({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          organizationId: req.context?.organizationId,
          search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    createRole: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (req.context?.organizationId && req.context.organizationId !== req.body.organizationId) {
          throw new AppError('VALIDATION_ERROR', 'Organization context mismatch', 400, { organizationId: ['Organization context mismatch'] });
        }
        const created = await roles.create(req.body);
        await recordAudit(req, {
          action: 'CREATE',
          domain: 'ACCESS',
          status: 'SUCCESS',
          organizationId: created.organizationId,
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'ROLE',
          resourceId: created.id,
          metadata: { code: created.code, name: created.name },
        });
        res.status(201).json(createMutationResponse(created, 'Role created'));
      } catch (error) {
        next(error);
      }
    },
    getRole: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await roles.get(req.params['id']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    updateRole: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const updated = await roles.update(req.params['id'], req.body);
        await recordAudit(req, {
          action: 'UPDATE',
          domain: 'ACCESS',
          status: 'SUCCESS',
          organizationId: updated?.organizationId ?? req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000',
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'ROLE',
          resourceId: updated?.id ?? req.params['id'],
        });
        res.status(200).json(createMutationResponse(updated, 'Role updated'));
      } catch (error) {
        next(error);
      }
    },
    listPermissions: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const data = await permissions.list({
          page: toQueryNumber(req.query['page']) ?? 1,
          pageSize: toQueryNumber(req.query['pageSize']) ?? 20,
          sortBy: typeof req.query['sortBy'] === 'string' ? req.query['sortBy'] : undefined,
          sortOrder: req.query['sortOrder'] === 'asc' || req.query['sortOrder'] === 'desc' ? req.query['sortOrder'] : undefined,
          status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
          domain: typeof req.query['domain'] === 'string' ? req.query['domain'] : undefined,
          action: typeof req.query['action'] === 'string' ? req.query['action'] : undefined,
          scope: typeof req.query['scope'] === 'string' ? req.query['scope'] as PermissionListQuery['scope'] : undefined,
        });
        res.status(200).json(createListResponse(data.data, data.pagination));
      } catch (error) {
        next(error);
      }
    },
    getPermission: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const item = await permissions.get(req.params['id']);
        res.status(200).json(createSingleResponse(item));
      } catch (error) {
        next(error);
      }
    },
    listRolePermissions: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const data = await rolePermissions.list(req.params['id']);
        res.status(200).json(createListResponse(data, { page: 1, pageSize: data.length || 1, total: data.length, totalPages: 1 }));
      } catch (error) {
        next(error);
      }
    },
    assignRolePermission: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const permission = await permissions.get(req.body.permissionId);
        await assertPermissionDelegable(req, permission);
        const created = await rolePermissions.assign(req.params['id'], req.body as RolePermissionCreateInput);
        await recordAudit(req, {
          action: 'PERMISSION_GRANTED',
          domain: 'ACCESS',
          status: 'SUCCESS',
          organizationId: req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000',
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'ROLE_PERMISSION',
          resourceId: created.id,
          scopeType: 'ORGANIZATION',
          scopeId: req.context?.organizationId ?? '',
          metadata: { roleId: req.params['id'], permissionId: req.body.permissionId },
        });
        res.status(201).json(createMutationResponse(created, 'Permission assigned'));
      } catch (error) {
        next(error);
      }
    },
    removeRolePermission: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const permission = await permissions.get(req.params['permissionId']);
        await rolePermissions.remove(req.params['id'], req.params['permissionId']);
        await recordAudit(req, {
          action: 'PERMISSION_REVOKED',
          domain: 'ACCESS',
          status: 'SUCCESS',
          organizationId: req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000',
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'ROLE_PERMISSION',
          scopeType: 'ORGANIZATION',
          scopeId: req.context?.organizationId ?? '',
          metadata: { roleId: req.params['id'], permissionId: req.params['permissionId'] },
        });
        res.status(200).json(createMutationResponse({ removed: true }, 'Permission removed'));
      } catch (error) {
        next(error);
      }
    },
    listUserRoles: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const data = await userRoles.list(req.params['id']);
        res.status(200).json(createListResponse(data, { page: 1, pageSize: data.length || 1, total: data.length, totalPages: 1 }));
      } catch (error) {
        next(error);
      }
    },
    assignUserRole: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const scope = resolveScope(req, req.body);
        await assertRestaurantAssignmentNotSelfManaged(req, req.params['id'], scope);
        const roleAssignments = await rolePermissions.list(req.body.roleId);
        for (const rolePermission of roleAssignments) {
          if (rolePermission.permission.status === 'ACTIVE') {
            await assertPermissionDelegable(req, rolePermission.permission, scope);
          }
        }
        const created = await userRoles.assign({
          userId: req.params['id'],
          roleId: req.body.roleId,
          scopeType: scope.scopeType,
          scopeId: scope.scopeId,
        });
        await recordAudit(req, {
          action: 'ROLE_ASSIGNED',
          domain: 'ACCESS',
          status: 'SUCCESS',
          organizationId: req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000',
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'USER_ROLE_ASSIGNMENT',
          resourceId: created.id,
          scopeType: scope.scopeType,
          scopeId: scope.scopeId,
          metadata: { userId: req.params['id'], roleId: req.body.roleId, scopeType: scope.scopeType, scopeId: scope.scopeId },
        });
        res.status(201).json(createMutationResponse(created, 'Role assigned'));
      } catch (error) {
        next(error);
      }
    },
    removeUserRole: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const scope = typeof req.query['scopeType'] === 'string' && typeof req.query['scopeId'] === 'string'
          ? {
            scopeType: req.query['scopeType'] as UserRoleAssignmentCreateInput['scopeType'],
            scopeId: req.query['scopeId'],
          }
          : resolveScopeFromContext(req);
        if (!scope) {
          throw new AppError('VALIDATION_ERROR', 'Scope is required to remove a role assignment.', 400, { scopeType: ['Scope is required.'] });
        }
        await assertRestaurantAssignmentNotSelfManaged(req, req.params['id'], scope);
        const assignments = await userRoles.list(req.params['id']);
        const target = assignments.find(({ assignment, role }) =>
          role.id === req.params['roleId'] &&
          assignment.scopeType === scope.scopeType &&
          assignment.scopeId === scope.scopeId);
        if (target?.role.code === 'INITIAL_ADMIN') {
          throw new AppError('RESOURCE_CONFLICT', 'The initial administrator assignment is system-critical and cannot be removed.', 409);
        }
        const user = await users.get(req.params['id']);
        if (target && scope.scopeType === 'ORGANIZATION' &&
            await isOrganizationAdministrator(user.id, user.organizationId)) {
          await assertAnotherOrganizationAdministrator(user.organizationId, user.id);
        }
        await userRoles.remove({
          userId: req.params['id'],
          roleId: req.params['roleId'],
          scopeType: scope.scopeType,
          scopeId: scope.scopeId,
        });
        await recordAudit(req, {
          action: 'ROLE_REMOVED',
          domain: 'ACCESS',
          status: 'SUCCESS',
          organizationId: req.context?.organizationId ?? '00000000-0000-0000-0000-000000000000',
          actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
          actorUserId: req.context?.authenticatedUserId ?? null,
          sessionId: req.context?.sessionId ?? null,
          resourceType: 'USER_ROLE_ASSIGNMENT',
          scopeType: scope.scopeType,
          scopeId: scope.scopeId,
          metadata: { userId: req.params['id'], roleId: req.params['roleId'], scopeType: scope.scopeType, scopeId: scope.scopeId },
        });
        res.status(200).json(createMutationResponse({ removed: true }, 'Role removed'));
      } catch (error) {
        next(error);
      }
    },
  };
}
