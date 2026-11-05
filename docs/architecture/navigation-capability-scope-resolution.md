# Navigation Capability Scope Resolution

## Audit findings

The capability API accepts an explicit `scopeType` and `scopeId`, validates that the resolved scope belongs to the authenticated organization, and evaluates candidate grants against that exact requested scope. Backend `isScopeWithin` permits organization/workspace/restaurant assignments to apply to descendants, but does not allow an outlet assignment to apply to its parent restaurant. The capability endpoint returns only grants effective for the requested scope. No backend authorization change is required.

`CapabilityService` previously stored one capability array and one `loadedScope`. `loadForCurrentContext()` requests the deepest selected scope, while Customer screens explicitly call `loadForScope('RESTAURANT', restaurantId)` because Customer APIs are restaurant-scoped. That second request replaced the single shared array and scope marker. With an outlet still selected, `can()` then failed its selected-scope cache check; shell navigation consequently appeared empty. The same single-scope design could discard in-flight results when a different required scope was loaded.

Application context changes clear capability state before refreshing the selected context. Backend-provided tenant options are validated by `TenantContextService`, and requested scope IDs must match the currently selected authorized hierarchy. The existing Customer and application-context lifecycle therefore supply trusted IDs; navigation does not derive them from route parameters.

Navigation items already declare capability scope separately from minimum context level. For example, kitchen access is restaurant-scoped but still requires an outlet context; POS requirements are outlet-scoped and retain AND semantics for the additional menu grant. The route guard previously loaded only the deepest current context and called `can()` against that one response, rather than loading each route requirement's declared scope. Customer screens independently load restaurant capabilities, and backend Customer routes independently enforce their restaurant capabilities.

## Scope-resolution contract

- Cache capability responses by exact `(scopeType, scopeId)`; never union grant arrays across scopes.
- Evaluate a navigation or route requirement only against the backend response for the scope declared by that requirement.
- Use the current authorized organization/workspace/restaurant/outlet IDs from `TenantContextService`; reject a scope outside that selected hierarchy.
- Preserve backend inheritance within each requested scope. A restaurant permission may be effective at a child outlet only when the backend says so; an outlet-only permission cannot authorize a restaurant requirement.
- Keep the existing selected-context `can()` API for feature code whose requirement applies to the selected context. Use explicit scope evaluation for navigation and route requirements that declare their own scope.
- Clear scope caches on context changes and logout. Discard stale responses by context generation and per-scope request generation. A refresh failure or expired cache fails closed.
- Load the distinct declared scopes needed by visible navigation requirements before declaring that no navigation items are authorized. Retain direct-route guards and backend authorization as independent enforcement layers.

## Navigation policy

The navigation service remains the source of route labels, paths, required capabilities, context-level requirements, and multi-capability AND semantics. The shell resolves each requirement's scope ID from the selected trusted tenant context and uses the exact-scope cache. Outlet-only POS/Kitchen capabilities are not replaced with restaurant-wide checks. A Customer navigation item is visible only when the backend confirms its actual `customers.READ` requirement for the selected restaurant.

The shell distinguishes capability evaluation in progress or failure from a completed evaluation with no authorized links. On restaurant/outlet switches it waits for the application-context capability refresh, then evaluates the navigation requirements for the new context. Logout/context invalidation clears the cache and protected links.

## Security boundary

Showing or hiding a sidebar link is not authorization. The application-context route guard loads and checks each route's declared capability scope; Customer UI checks the restaurant-scoped permissions it needs; and the backend continues to validate authenticated identity, tenant scope, and capability on every API request. Client scope-aware evaluation does not create or broaden a grant.
