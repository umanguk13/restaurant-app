import { AppError } from '../../../shared/errors/app-error';
import { AuthenticatedIdentity } from '../../auth/domain/entities';
import { AuthorizationRepositories } from '../domain/repositories';
import { Capability, buildCapabilityCode } from '../domain/capabilities';
import { AuthorizationResult } from '../domain/authorization-result';
import { AuthorizationScope, AuthorizationScopeRef, buildOrganizationScope, buildOutletScope, buildRestaurantScope, buildWorkspaceScope, isPermissionScopeApplicable, isScopeWithin } from '../domain/scope';

async function resolveScopeRef(dependencies: AuthorizationRepositories, reference: AuthorizationScopeRef): Promise<AuthorizationScope | null> {
  if (reference.scopeType === 'ORGANIZATION') {
    const organization = await dependencies.organizations.findById(reference.scopeId);
    return organization && organization.status !== 'INACTIVE' ? buildOrganizationScope(organization.id) : null;
  }

  if (reference.scopeType === 'WORKSPACE') {
    const workspace = await dependencies.workspaces.findById(reference.scopeId);
    return workspace && workspace.status !== 'INACTIVE'
      ? buildWorkspaceScope(workspace.organizationId, workspace.id)
      : null;
  }

  if (reference.scopeType === 'RESTAURANT') {
    const restaurant = await dependencies.restaurants.findById(reference.scopeId);
    if (!restaurant || restaurant.status === 'INACTIVE') return null;
    const workspace = await dependencies.workspaces.findById(restaurant.workspaceId);
    return workspace && workspace.status !== 'INACTIVE'
      ? buildRestaurantScope(workspace.organizationId, workspace.id, restaurant.id)
      : null;
  }

  const outlet = await dependencies.outlets.findById(reference.scopeId);
  if (!outlet || outlet.status === 'INACTIVE') return null;
  const restaurant = await dependencies.restaurants.findById(outlet.restaurantId);
  if (!restaurant || restaurant.status === 'INACTIVE') return null;
  const workspace = await dependencies.workspaces.findById(restaurant.workspaceId);
  return workspace && workspace.status !== 'INACTIVE'
    ? buildOutletScope(workspace.organizationId, workspace.id, restaurant.id, outlet.id)
    : null;
}

export function createAuthorizationService(dependencies: AuthorizationRepositories) {
  const can = async (identity: AuthenticatedIdentity, capability: Capability, scopeRef: AuthorizationScopeRef): Promise<AuthorizationResult> => {
    try {
      const capabilityCode = buildCapabilityCode(capability);
      const user = await dependencies.users.findByIdForAuth(identity.userId);
      if (!user || user.status !== 'ACTIVE' || user.organizationId !== identity.organizationId) {
        return {
          allowed: false,
          capabilityCode,
          capability,
          scope: { organizationId: identity.organizationId, scopeType: scopeRef.scopeType, scopeId: scopeRef.scopeId },
          denialReason: 'FORBIDDEN',
        };
      }

      const requestedScope = await resolveScopeRef(dependencies, scopeRef);
      if (!requestedScope) {
        return {
          allowed: false,
          capabilityCode,
          capability,
          scope: { organizationId: identity.organizationId, scopeType: scopeRef.scopeType, scopeId: scopeRef.scopeId },
          denialReason: 'INVALID_AUTHORIZATION_SCOPE',
        };
      }
      if (requestedScope.organizationId !== identity.organizationId) {
        return {
          allowed: false,
          capabilityCode,
          capability,
          scope: requestedScope,
          denialReason: 'FORBIDDEN',
        };
      }

      const assignments = await dependencies.assignments.listByUser(identity.userId);
      for (const assignmentView of assignments) {
        if (assignmentView.role.status !== 'ACTIVE') {
          continue;
        }
        const assignmentScope = await resolveScopeRef(dependencies, { scopeType: assignmentView.assignment.scopeType, scopeId: assignmentView.assignment.scopeId });
        if (!assignmentScope || !isScopeWithin(assignmentScope, requestedScope)) {
          continue;
        }

        const permissions = await dependencies.rolePermissions.listByRole(assignmentView.role.id);
        for (const permissionView of permissions) {
          const permission = permissionView.permission;
          if (permission.status !== 'ACTIVE') {
            continue;
          }
          if (permission.domain !== capability.domain || permission.action !== capability.action) {
            continue;
          }
          if (!isPermissionScopeApplicable(permission.scope, capability.scope)) {
            continue;
          }

          return {
            allowed: true,
            capabilityCode,
            capability,
            scope: requestedScope,
            matchedRoleId: assignmentView.role.id,
            matchedAssignmentId: assignmentView.assignment.id,
            matchedPermissionId: permission.id,
          };
        }
      }

      return {
        allowed: false,
        capabilityCode,
        capability,
        scope: requestedScope,
        denialReason: 'FORBIDDEN',
      };
    } catch (error) {
      throw new AppError('DATABASE_ERROR', 'Authorization evaluation failed.', 503, {}, error);
    }
  };
  const capabilities = async (identity: AuthenticatedIdentity, scopeRef: AuthorizationScopeRef): Promise<Capability[]> => {
    try {
      const requestedScope = await resolveScopeRef(dependencies, scopeRef);
      if (!requestedScope) {
        throw new AppError('INVALID_AUTHORIZATION_SCOPE', 'Unable to determine authorization scope.', 400);
      }
      if (requestedScope.organizationId !== identity.organizationId) {
        throw new AppError('FORBIDDEN', 'The requested scope is outside the authenticated organization.', 403);
      }

      const user = await dependencies.users.findByIdForAuth(identity.userId);
      if (!user || user.status !== 'ACTIVE' || user.organizationId !== identity.organizationId) return [];

      // Evaluate every grant in one pass using the same rules as can(), without per-capability queries.
      const assignments = await dependencies.assignments.listByUser(identity.userId);
      const candidates = new Map<string, Capability>();
      const effective: Array<{ domain: string; action: string; scope: Capability['scope'] }> = [];
      const rolePermissionCache = new Map<string, Awaited<ReturnType<typeof dependencies.rolePermissions.listByRole>>>();
      const assignmentScopeCache = new Map<string, AuthorizationScope | null>();
      for (const assignmentView of assignments) {
        if (assignmentView.role.status !== 'ACTIVE') continue;
        let permissions = rolePermissionCache.get(assignmentView.role.id);
        if (!permissions) {
          permissions = await dependencies.rolePermissions.listByRole(assignmentView.role.id);
          rolePermissionCache.set(assignmentView.role.id, permissions);
        }
        const scopeKey = `${assignmentView.assignment.scopeType}:${assignmentView.assignment.scopeId}`;
        if (!assignmentScopeCache.has(scopeKey)) {
          assignmentScopeCache.set(scopeKey, await resolveScopeRef(dependencies, {
            scopeType: assignmentView.assignment.scopeType,
            scopeId: assignmentView.assignment.scopeId,
          }));
        }
        const assignmentScope = assignmentScopeCache.get(scopeKey);
        const appliesToRequestedScope = !!assignmentScope && isScopeWithin(assignmentScope, requestedScope);
        for (const { permission } of permissions) {
          if (permission.status !== 'ACTIVE') continue;
          const capability: Capability = {
            domain: permission.domain,
            action: permission.action,
            scope: permission.scope,
          };
          candidates.set(buildCapabilityCode(capability), capability);
          if (appliesToRequestedScope) effective.push(capability);
        }
      }

      const granted: Capability[] = [];
      for (const capability of candidates.values()) {
        const allowed = effective.some((permission) =>
          permission.domain === capability.domain &&
          permission.action === capability.action &&
          isPermissionScopeApplicable(permission.scope, capability.scope));
        if (allowed) granted.push(capability);
      }
      return granted;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('DATABASE_ERROR', 'Capability evaluation failed.', 503, {}, error);
    }
  };
  const assignedScopes = async (identity: AuthenticatedIdentity): Promise<AuthorizationScopeRef[]> => {
    const user = await dependencies.users.findByIdForAuth(identity.userId);
    if (!user || user.status !== 'ACTIVE' || user.organizationId !== identity.organizationId) return [];

    const assignments = await dependencies.assignments.listByUser(identity.userId);
    const scopes = new Map<string, AuthorizationScopeRef>();
    const permissionCache = new Map<string, Awaited<ReturnType<typeof dependencies.rolePermissions.listByRole>>>();
    const scopeCache = new Map<string, AuthorizationScope | null>();
    for (const assignment of assignments) {
      if (assignment.role.status !== 'ACTIVE') continue;
      const scopeRef = { scopeType: assignment.assignment.scopeType, scopeId: assignment.assignment.scopeId };
      const key = `${scopeRef.scopeType}:${scopeRef.scopeId}`;
      if (!scopeCache.has(key)) scopeCache.set(key, await resolveScopeRef(dependencies, scopeRef));
      const scope = scopeCache.get(key);
      if (!scope || scope.organizationId !== identity.organizationId) continue;

      let permissions = permissionCache.get(assignment.role.id);
      if (!permissions) {
        permissions = await dependencies.rolePermissions.listByRole(assignment.role.id);
        permissionCache.set(assignment.role.id, permissions);
      }
      if (permissions.some(({ permission }) => permission.status === 'ACTIVE')) scopes.set(key, scopeRef);
    }
    return [...scopes.values()];
  };
  const hasEffectiveAssignmentInScope = async (identity: AuthenticatedIdentity, scopeRef: AuthorizationScopeRef): Promise<boolean> => {
    const requestedScope = await resolveScopeRef(dependencies, scopeRef);
    if (!requestedScope || requestedScope.organizationId !== identity.organizationId) return false;

    for (const assignedScopeRef of await assignedScopes(identity)) {
      const assignedScope = await resolveScopeRef(dependencies, assignedScopeRef);
      if (assignedScope && isScopeWithin(assignedScope, requestedScope)) return true;
    }
    return false;
  };
  const restaurantBoundScope = async (identity: AuthenticatedIdentity): Promise<{
    restaurantId: string;
    workspaceId: string;
    outletIds: string[];
    restaurantWide: boolean;
  } | null> => {
    const scopes = await assignedScopes(identity);
    if (scopes.length === 0 || scopes.some((scope) =>
      scope.scopeType === 'ORGANIZATION' || scope.scopeType === 'WORKSPACE')) {
      return null;
    }

    const resolvedScopes = await Promise.all(scopes.map((scope) => resolveScopeRef(dependencies, scope)));
    if (resolvedScopes.some((scope) => !scope?.restaurantId || !scope.workspaceId)) return null;
    const restaurantIds = new Set(resolvedScopes.map((scope) => scope!.restaurantId!));
    const workspaceIds = new Set(resolvedScopes.map((scope) => scope!.workspaceId!));
    if (restaurantIds.size !== 1 || workspaceIds.size !== 1) return null;

    return {
      restaurantId: [...restaurantIds][0],
      workspaceId: [...workspaceIds][0],
      outletIds: scopes.filter((scope) => scope.scopeType === 'OUTLET').map((scope) => scope.scopeId),
      restaurantWide: scopes.some((scope) => scope.scopeType === 'RESTAURANT'),
    };
  };
  return { can, capabilities, assignedScopes, hasEffectiveAssignmentInScope, restaurantBoundScope };
}