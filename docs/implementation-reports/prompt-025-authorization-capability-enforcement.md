# Prompt 025 - Authorization, Capability Resolution & Scope Enforcement

**Status:** Complete

## Architecture

Prompt 025 added a dedicated authorization module that sits between authentication and the business handlers. Authentication continues to establish identity and session state; authorization now evaluates the caller's scoped capabilities against the requested resource scope.

## Capability model

- The backend continues to use the canonical `can(domain, action, scope?)` concept.
- The implementation resolves the matching permission through the existing normalized `Permission` catalog.
- Permission codes remain stable and are treated as security contracts.

## Scope model

- Supported scopes: organization, workspace, restaurant, outlet.
- Parent assignments can authorize descendant resources when the permission scope is broad enough.
- Permission scope is authoritative and is used to determine inheritance eligibility.

## Role/permission resolution

- Authorization resolves through authenticated user -> user role assignments -> role -> role permissions -> permission.
- The same user can hold different roles at different scopes.
- Role-name checks are not used.

## Resource scope resolution

- Organization, workspace, restaurant, and outlet resource scopes are resolved from persisted records rather than trusted request headers.
- Cross-organization access is denied when the resolved ownership chain does not match the assignment chain.

## Middleware/guard design

- Protected routes use reusable Express middleware.
- Each route declares the required capability and a scope resolver.
- The middleware fails closed if authentication is missing, scope resolution fails, or no permission matches.

## Protected endpoints

- Access-control endpoints for users, roles, permissions, user-role assignments, and role-permission assignments.
- Tenancy endpoints for organizations, workspaces, restaurants, and outlets.
- Authenticated user/session routes remain authenticated but are not forced through administrative authorization checks.

## 401/403 behavior

- `401` is returned when authentication is missing or invalid.
- `403` is returned when the caller is authenticated but lacks a matching scoped capability.
- `400` is returned when the route cannot establish a valid authorization scope.

## Cross-tenant protection

- The authorization service denies sibling organization, workspace, restaurant, and outlet access.
- Protected route guards do not trust `X-Organization-Id` or similar headers as proof of access.

## Scope inheritance

- Organization assignments can cover descendant resources in the same organization.
- Workspace assignments can cover descendant restaurants and outlets in that workspace.
- Restaurant assignments can cover descendant outlets in that restaurant.
- Outlet assignments are limited to that outlet.

## Fail-closed behavior

- Permission lookup failures stop the request.
- Assignment lookup failures stop the request.
- Resource scope resolution failures stop the request.
- Database failures are surfaced as safe authorization errors.

## Tests

- Unit coverage was added for scoped capability matching and fail-closed behavior.
- Middleware coverage was added for 401, 403, and authorized requests.

## Security matrix

- User from Organization A and resource from Organization A with a valid capability: allow.
- User from Organization A and resource from Organization B: deny.
- Restaurant-scoped role and assigned restaurant resource: allow.
- Restaurant-scoped role and sibling restaurant: deny.
- Outlet-scoped role and assigned outlet: allow.
- Outlet-scoped role and sibling outlet: deny.
- Authenticated user without a matching permission: deny.
- Unauthenticated user on a protected route: 401.
- Organization-level permission for a child restaurant resource: allow when the inheritance rule permits it.
- Authorization repository failure: fail closed.

## OpenAPI changes

- Added bearer-auth security documentation.
- Added protected-route security metadata.
- Documented `401` and `403` behavior for the authorization surface.

## Files created

- `server/src/modules/authorization/domain/scope.ts`
- `server/src/modules/authorization/domain/capabilities.ts`
- `server/src/modules/authorization/domain/authorization-result.ts`
- `server/src/modules/authorization/domain/repositories.ts`
- `server/src/modules/authorization/application/use-cases.ts`
- `server/src/modules/authorization/presentation/middleware.ts`
- `server/src/modules/authorization/index.ts`
- `docs/architecture/authorization-enforcement.md`
- `docs/prompts/prompt-025-authorization-capability-enforcement.md`
- `docs/implementation-reports/prompt-025-authorization-capability-enforcement.md`

## Files modified

- `server/src/modules/access/domain/entities.ts`
- `server/src/modules/access/domain/capabilities.ts`
- `server/src/modules/access/presentation/validators.ts`
- `server/src/modules/access/presentation/routes.ts`
- `server/src/modules/tenancy/presentation/routes.ts`
- `server/src/middleware/authentication.middleware.ts`
- `server/src/shared/errors/error-codes.ts`
- `server/src/infrastructure/openapi/openapi.ts`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/entity-relationships.md`
- `docs/architecture/authorization-contract.md`
- `docs/prompt-log.md`

## Commands executed

- `npm run server:build`
- `npm run server:test`
- `npm run build:client`

## Build results

- Backend TypeScript build succeeded.
- Backend tests passed.
- Angular frontend build succeeded.

## Test results

- 11 backend test suites passed.
- 41 backend tests passed.

## PostgreSQL verification status

- Not verified against a live PostgreSQL instance in this environment.

## Known limitations

- The implementation uses direct database-backed authorization evaluation and does not introduce Redis caching.
- Authorization is currently focused on the tenancy and access-control surfaces that exist in the repository today.

## Explicit non-implementation

- Redis: not introduced
- RabbitMQ: not introduced
- WebSockets: not introduced
- Module Federation: not introduced
- Angular authorization UI guards: not introduced

## Recommended next step

Use the new authorization middleware as the default guard pattern for subsequent business domains and keep capability additions aligned with the canonical permission catalog.