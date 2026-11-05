# Authorization Enforcement

The authorization layer sits between authentication and business handlers. Authentication answers who the caller is; authorization answers whether that caller can perform the requested action on the requested resource scope.

## Capability model

The backend reuses the canonical capability contract:

```ts
can(domain, action, scope?)
```

The implementation uses the existing normalized `Permission` catalog, so each capability maps to a stable permission code such as `users.read.organization` or `restaurants.read.workspace`.

## Role and permission resolution

Authorization resolves effective access through:

1. Authenticated user
2. User role assignments
3. Roles
4. Role permissions
5. Permissions

The same user may hold different roles at different scopes, and the route guard only allows access when at least one assignment, role, and permission combination matches the requested capability.

## Scope model

The supported scope hierarchy is:

- Organization
- Workspace
- Restaurant
- Outlet

Role assignments are evaluated against the requested resource scope. A parent assignment can authorize descendant resources when the permission scope is broad enough and the requested resource remains inside the assigned subtree.

## Inheritance rules

The enforcement rules are explicit:

- An organization assignment can cover workspace, restaurant, and outlet resources within the same organization.
- A workspace assignment can cover restaurants and outlets within that workspace.
- A restaurant assignment can cover outlets within that restaurant.
- An outlet assignment only covers that outlet.

Permission scope is authoritative. A broader permission scope can satisfy a narrower request, but a narrower permission scope cannot satisfy a broader request.

## Resource ownership resolution

Authorization never trusts tenant headers as proof of access. Route guards resolve the actual ownership chain from the persisted records before allowing a protected operation.

That means:

- organization resources are resolved by organization lookup
- workspace resources are resolved through workspace -> organization
- restaurant resources are resolved through restaurant -> workspace -> organization
- outlet resources are resolved through outlet -> restaurant -> workspace -> organization

## Fail-closed behavior

The guard fails closed whenever a capability, assignment, or resource scope cannot be resolved. Authorization failures never continue the request.

Safe denial modes include:

- `UNAUTHORIZED` when no authenticated identity is present
- `INVALID_AUTHORIZATION_SCOPE` when the resource scope cannot be established
- `FORBIDDEN` when the user lacks a matching permission
- `DATABASE_ERROR` when the authorization lookup fails

## Middleware

Authorization is enforced through reusable Express middleware. Each protected route declares:

- the required capability
- a scope resolver for the current request

The middleware performs the permission check centrally instead of duplicating authorization logic in each controller.

## Performance and caching

The current implementation evaluates permissions directly from the database and keeps the design compatible with future request-level or Redis-backed caching. No Redis cache was introduced in this checkpoint.

## Audit readiness

The architecture is prepared for future audit integration around:

- role assignment changes
- role permission changes
- authorization-sensitive configuration changes
- denied security-sensitive operations where appropriate

## Boundary with authentication

Authentication and authorization remain separate:

- authentication establishes identity and session state
- authorization evaluates scoped capabilities for that identity

`/auth/me` and password change remain authenticated flows, not administrative authorization checks.