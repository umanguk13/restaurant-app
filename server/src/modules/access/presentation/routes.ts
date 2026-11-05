import { NextFunction, Request, Response, Router } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService, AuthorizationScopeRef } from '../../authorization';
import {
  permissionListSchema,
  permissionParamsSchema,
  roleCreateSchema,
  roleListSchema,
  roleParamsSchema,
  rolePermissionCreateSchema,
  rolePermissionParamsSchema,
  roleUpdateSchema,
  userCreateSchema,
  userListSchema,
  userParamsSchema,
  userRoleCreateSchema,
  userRoleParamsSchema,
  userRoleScopeQuerySchema,
  userUpdateSchema,
} from './validators';
import { createAccessControllers } from './controllers';
import { SequelizePermissionRepository, SequelizeRolePermissionRepository, SequelizeRoleRepository, SequelizeUserRepository, SequelizeUserRoleAssignmentRepository } from '../infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';

function createAuthorizationDependencies() {
  return {
    users: new SequelizeAuthUserRepository(),
    assignments: new SequelizeUserRoleAssignmentRepository(),
    rolePermissions: new SequelizeRolePermissionRepository(),
    organizations: new SequelizeOrganizationRepository(),
    workspaces: new SequelizeWorkspaceRepository(),
    restaurants: new SequelizeRestaurantRepository(),
    outlets: new SequelizeOutletRepository(),
  };
}

function organizationScope(req: Request): AuthorizationScopeRef | null {
  return req.context?.organizationId ? { scopeType: 'ORGANIZATION', scopeId: req.context.organizationId } : null;
}

function userScopeResolver(repositories: ReturnType<typeof createAccessRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const user = await repositories.users.findById(req.params['id']);
    return user ? { scopeType: 'ORGANIZATION', scopeId: user.organizationId } : null;
  };
}

function roleScopeResolver(repositories: ReturnType<typeof createAccessRepositories>) {
  return async (req: Request): Promise<AuthorizationScopeRef | null> => {
    const role = await repositories.roles.findById(req.params['id']);
    return role ? { scopeType: 'ORGANIZATION', scopeId: role.organizationId } : null;
  };
}

function contextScope(req: Request): AuthorizationScopeRef | null {
  if (req.context?.outletId) return { scopeType: 'OUTLET', scopeId: req.context.outletId };
  if (req.context?.restaurantId) return { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId };
  if (req.context?.workspaceId) return { scopeType: 'WORKSPACE', scopeId: req.context.workspaceId };
  return organizationScope(req);
}

function assignmentScopeResolver(req: Request): AuthorizationScopeRef | null {
  const scopeType = (req.body?.scopeType ?? req.query['scopeType']) as AuthorizationScopeRef['scopeType'] | undefined;
  const scopeId = (req.body?.scopeId ?? req.query['scopeId']) as string | undefined;
  if (scopeType && scopeId) return { scopeType, scopeId };
  return contextScope(req);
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

interface AccessRouteDependencies {
  config: AppConfig;
  databaseManager: DatabaseManager;
}

export function createAccessRouter(dependencies: AccessRouteDependencies): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();

  if (!sequelize) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction): void => {
      next(new AppError('DATABASE_ERROR', 'Access control module requires a configured database.', 503));
    };

    router.get('/users', unavailable);
    router.post('/users', unavailable);
    router.get('/users/:id', unavailable);
    router.patch('/users/:id', unavailable);
    router.get('/users/:id/roles', unavailable);
    router.post('/users/:id/roles', unavailable);
    router.delete('/users/:id/roles/:roleId', unavailable);

    router.get('/roles', unavailable);
    router.post('/roles', unavailable);
    router.get('/roles/:id', unavailable);
    router.patch('/roles/:id', unavailable);
    router.get('/roles/:id/permissions', unavailable);
    router.post('/roles/:id/permissions', unavailable);
    router.delete('/roles/:id/permissions/:permissionId', unavailable);

    router.get('/permissions', unavailable);
    router.get('/permissions/:id', unavailable);
    return router;
  }

  const controllers = createAccessControllers(dependencies.databaseManager, dependencies.config);
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService(createAuthorizationDependencies());
  const repositories = createAccessRepositories();

  router.use(authMiddleware);

  router.get('/users', validateRequest({ query: userListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'users', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: organizationScope }), controllers.listUsers);
  router.post('/users', validateRequest({ body: userCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'users', action: 'CREATE', scope: 'ORGANIZATION' }, resolveScope: organizationScope }), controllers.createUser);
  router.get('/users/:id', validateRequest({ params: userParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'users', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: userScopeResolver(repositories) }), controllers.getUser);
  router.patch('/users/:id', validateRequest({ params: userParamsSchema, body: userUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'users', action: 'UPDATE', scope: 'ORGANIZATION' }, resolveScope: userScopeResolver(repositories) }), controllers.updateUser);
  router.get('/users/:id/roles', validateRequest({ params: userParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'users', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: userScopeResolver(repositories) }), controllers.listUserRoles);
  router.post('/users/:id/roles', validateRequest({ params: userParamsSchema, body: userRoleCreateSchema }), createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain: 'users', action: 'ASSIGN', scope: (assignmentScopeResolver(req)?.scopeType ?? 'ORGANIZATION') }), resolveScope: assignmentScopeResolver }), controllers.assignUserRole);
  router.delete('/users/:id/roles/:roleId', validateRequest({ params: userRoleParamsSchema, query: userRoleScopeQuerySchema }), createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain: 'users', action: 'REMOVE', scope: (assignmentScopeResolver(req)?.scopeType ?? 'ORGANIZATION') }), resolveScope: assignmentScopeResolver }), controllers.removeUserRole);

  router.get('/roles', validateRequest({ query: roleListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'roles', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: organizationScope }), controllers.listRoles);
  router.post('/roles', validateRequest({ body: roleCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'roles', action: 'CREATE', scope: 'ORGANIZATION' }, resolveScope: organizationScope }), controllers.createRole);
  router.get('/roles/:id', validateRequest({ params: roleParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'roles', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: roleScopeResolver(repositories) }), controllers.getRole);
  router.patch('/roles/:id', validateRequest({ params: roleParamsSchema, body: roleUpdateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'roles', action: 'UPDATE', scope: 'ORGANIZATION' }, resolveScope: roleScopeResolver(repositories) }), controllers.updateRole);
  router.get('/roles/:id/permissions', validateRequest({ params: roleParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'roles', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: roleScopeResolver(repositories) }), controllers.listRolePermissions);
  router.post('/roles/:id/permissions', validateRequest({ params: roleParamsSchema, body: rolePermissionCreateSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'permissions', action: 'ASSIGN', scope: 'ORGANIZATION' }, resolveScope: roleScopeResolver(repositories) }), controllers.assignRolePermission);
  router.delete('/roles/:id/permissions/:permissionId', validateRequest({ params: rolePermissionParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'permissions', action: 'REMOVE', scope: 'ORGANIZATION' }, resolveScope: roleScopeResolver(repositories) }), controllers.removeRolePermission);

  router.get('/permissions', validateRequest({ query: permissionListSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'permissions', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: organizationScope }), controllers.listPermissions);
  router.get('/permissions/:id', validateRequest({ params: permissionParamsSchema }), createAuthorizationMiddleware(authorization, { capability: { domain: 'permissions', action: 'READ', scope: 'ORGANIZATION' }, resolveScope: organizationScope }), controllers.getPermission);

  return router;
}
