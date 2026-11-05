export type AuthorizationScopeType = 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';

export interface AuthorizationScopeRef {
  scopeType: AuthorizationScopeType;
  scopeId: string;
}

export interface AuthorizationScope {
  organizationId: string;
  workspaceId?: string;
  restaurantId?: string;
  outletId?: string;
  scopeType: AuthorizationScopeType;
  scopeId: string;
}

const scopeRank: Record<AuthorizationScopeType, number> = {
  ORGANIZATION: 1,
  WORKSPACE: 2,
  RESTAURANT: 3,
  OUTLET: 4,
};

export function isPermissionScopeApplicable(permissionScope: AuthorizationScopeType, requestedScope: AuthorizationScopeType): boolean {
  return scopeRank[permissionScope] <= scopeRank[requestedScope];
}

export function isScopeWithin(ancestor: AuthorizationScope, descendant: AuthorizationScope): boolean {
  if (ancestor.organizationId !== descendant.organizationId) return false;
  if (ancestor.scopeType === 'ORGANIZATION') return true;
  if (ancestor.scopeType === 'WORKSPACE') return ancestor.workspaceId === descendant.workspaceId && scopeRank[descendant.scopeType] >= scopeRank[ancestor.scopeType];
  if (ancestor.scopeType === 'RESTAURANT') return ancestor.restaurantId === descendant.restaurantId && scopeRank[descendant.scopeType] >= scopeRank[ancestor.scopeType];
  return ancestor.outletId === descendant.outletId && descendant.scopeType === 'OUTLET';
}

export function buildOrganizationScope(organizationId: string): AuthorizationScope {
  return { organizationId, scopeType: 'ORGANIZATION', scopeId: organizationId };
}

export function buildWorkspaceScope(organizationId: string, workspaceId: string): AuthorizationScope {
  return { organizationId, workspaceId, scopeType: 'WORKSPACE', scopeId: workspaceId };
}

export function buildRestaurantScope(organizationId: string, workspaceId: string, restaurantId: string): AuthorizationScope {
  return { organizationId, workspaceId, restaurantId, scopeType: 'RESTAURANT', scopeId: restaurantId };
}

export function buildOutletScope(organizationId: string, workspaceId: string, restaurantId: string, outletId: string): AuthorizationScope {
  return { organizationId, workspaceId, restaurantId, outletId, scopeType: 'OUTLET', scopeId: outletId };
}