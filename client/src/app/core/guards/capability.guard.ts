import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChildFn, Router } from '@angular/router';
import { forkJoin, map, Observable, of } from 'rxjs';
import { Capability } from '../auth/auth.models';
import { CapabilityService } from '../auth/capability.service';
import { NavigationService } from '../services/navigation.service';
import { TenantContextService } from '../services/tenant-context.service';

export const capabilityGuard: CanActivateChildFn = (route) => {
  return evaluateCapabilityRequirement(
    route,
    inject(Router),
    inject(NavigationService),
    inject(TenantContextService),
    inject(CapabilityService),
  );
};

export function evaluateCapabilityRequirement(
  route: ActivatedRouteSnapshot,
  router: Router,
  navigation: NavigationService,
  tenant: TenantContextService,
  capabilities: CapabilityService,
): Observable<boolean | ReturnType<Router['createUrlTree']>> {
  const routePath = (route.pathFromRoot ?? [route])
    .map((snapshot) => snapshot.routeConfig?.path)
    .filter((path): path is string => !!path)
    .join('/');
  const navigationRequirement = navigation.requirementForRoute(routePath);
  const explicitRequirements: unknown = route.data['capabilities'];
  const requiredCandidates: unknown[] = route.data['capability']
    ? [route.data['capability']]
    : Array.isArray(explicitRequirements)
      ? explicitRequirements
      : navigationRequirement?.requiredCapability
        ? [navigationRequirement.requiredCapability, ...(navigationRequirement.additionalRequiredCapabilities ?? [])]
        : [];
  if (requiredCandidates.length === 0) return of(true);
  const required = requiredCandidates.filter(isCapability);
  if (required.length !== requiredCandidates.length) return of(router.createUrlTree(['/forbidden']));

  const contextLevel = route.data['contextLevel'] ?? navigationRequirement?.requiredContextLevel ?? required[0].scope;
  const context = tenant.context();
  const currentLevel = context.outletId ? 3 : context.restaurantId ? 2 : context.workspaceId ? 1 : 0;
  const requiredLevel = ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'].indexOf(String(contextLevel));
  if (requiredLevel < 0) return of(router.createUrlTree(['/forbidden']));
  if (currentLevel < requiredLevel) return of(router.createUrlTree(['/context']));

  const scopeIds = new Map<Capability['scope'], string | null>([
    ['ORGANIZATION', context.organizationId],
    ['WORKSPACE', context.workspaceId],
    ['RESTAURANT', context.restaurantId],
    ['OUTLET', context.outletId],
  ]);
  const requiredScopes = [...new Set(required.map((requirement) => requirement.scope))];
  const resolvedScopeIds = new Map<Capability['scope'], string>();
  for (const scope of requiredScopes) {
    const scopeId = scopeIds.get(scope);
    if (!scopeId) return of(router.createUrlTree(['/forbidden']));
    resolvedScopeIds.set(scope, scopeId);
  }

  return forkJoin(requiredScopes.map((scope) =>
    capabilities.loadForScope(scope, resolvedScopeIds.get(scope)!),
  )).pipe(
    map((loaded) => {
      const failedIndex = loaded.findIndex((result) => !result);
      if (failedIndex >= 0) {
        const failedScope = requiredScopes[failedIndex];
        const failedScopeId = resolvedScopeIds.get(failedScope)!;
        return router.createUrlTree([
          capabilities.hasErrorForScope(failedScope, failedScopeId) &&
          !capabilities.authorizationDeniedForScope(failedScope, failedScopeId)
            ? '/context-error'
            : '/forbidden',
        ]);
      }
      return required.every((requirement) =>
        capabilities.canForScope(requirement, resolvedScopeIds.get(requirement.scope)!),
      ) || router.createUrlTree(['/forbidden']);
    }),
  );
}

function isCapability(value: unknown): value is Capability {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate['domain'] === 'string' &&
    typeof candidate['action'] === 'string' &&
    ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'].includes(String(candidate['scope']));
}
