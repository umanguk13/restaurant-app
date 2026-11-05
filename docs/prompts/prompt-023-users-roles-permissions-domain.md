# Prompt 023 - Users, Roles & Permissions Domain

**Status:** Complete

## Result Log

Prompt 023 implemented the access-control backend domain for Users, Roles, Permissions, UserRoleAssignments, and RolePermissions. The module builds on the tenancy hierarchy from Prompt 022 and adds a capability-oriented authorization foundation without introducing authentication or enforcement middleware.

## Completed

- Added the access-control domain module under `server/src/modules/access/`.
- Defined canonical domain entities for User, Role, Permission, UserRoleAssignment, and RolePermission.
- Added a reusable capability representation for `can(domain, action, scope?)`.
- Added repository interfaces and Sequelize-backed repository implementations.
- Added Sequelize models for `users`, `roles`, `permissions`, `user_role_assignments`, and `role_permissions`.
- Added migrations in dependency order and seeded a minimal foundational permission catalog.
- Added application use cases for user, role, permission, role-permission, and user-role flows.
- Added Joi validation for list, create, update, and assignment requests.
- Added controllers and routes for user, role, permission, role-permission, and user-role endpoints.
- Added a database-unavailable fallback so the app still boots when PostgreSQL is not configured.
- Added OpenAPI path and schema coverage for the access-control resources.
- Added unit tests for user, role, permission, role-permission, and user-role use cases.
- Added an integration test covering the route fallback when the database is disabled.
- Updated the architecture docs to describe the access-control domain and capability model.

## Files created

- `server/src/modules/access/domain/entities.ts`
- `server/src/modules/access/domain/repositories.ts`
- `server/src/modules/access/domain/capabilities.ts`
- `server/src/modules/access/application/use-cases.ts`
- `server/src/modules/access/infrastructure/models.ts`
- `server/src/modules/access/infrastructure/mappers.ts`
- `server/src/modules/access/infrastructure/repositories.ts`
- `server/src/modules/access/infrastructure/migrations/002-create-access.ts`
- `server/src/modules/access/presentation/validators.ts`
- `server/src/modules/access/presentation/controllers.ts`
- `server/src/modules/access/presentation/routes.ts`
- `server/src/modules/access/index.ts`
- `server/tests/unit/access.use-cases.test.ts`
- `server/tests/integration/access.routes.test.ts`
- `docs/architecture/access-control-domain.md`
- `docs/prompts/prompt-023-users-roles-permissions-domain.md`
- `docs/implementation-reports/prompt-023-users-roles-permissions.md`

## Files modified

- `package.json`
- `docs/prompt-log.md`
- `docs/architecture/authorization-contract.md`
- `docs/architecture/entity-relationships.md`
- `server/src/routes/index.ts`
- `server/src/infrastructure/openapi/openapi.ts`
- `server/src/modules/access/presentation/validators.ts`

## Database migrations

- `002-create-access.ts` creates `users`, `roles`, `permissions`, `user_role_assignments`, and `role_permissions`.
- Permissions are seeded as system-defined capabilities.
- Unique constraints are enforced for user email within organization, role code within organization, permission code globally, user-role-scope assignment, and role-permission pair.

## Sequelize models

- UserModel
- RoleModel
- PermissionModel
- UserRoleAssignmentModel
- RolePermissionModel

## Domain entities

- User
- Role
- Permission
- UserRoleAssignment
- RolePermission

## Repository interfaces

- UserRepository
- RoleRepository
- PermissionRepository
- UserRoleAssignmentRepository
- RolePermissionRepository

## Repository implementations

- SequelizeUserRepository
- SequelizeRoleRepository
- SequelizePermissionRepository
- SequelizeUserRoleAssignmentRepository
- SequelizeRolePermissionRepository

## Use cases

- CreateUser
- GetUser
- ListUsers
- UpdateUser
- CreateRole
- GetRole
- ListRoles
- UpdateRole
- GetPermission
- ListPermissions
- AssignPermissionToRole
- RemovePermissionFromRole
- ListRolePermissions
- AssignRoleToUser
- RemoveRoleFromUser
- ListUserRoles

## Controllers

- User controller handlers for list, create, get, update, and user-role assignment routes.
- Role controller handlers for list, create, get, update, and role-permission routes.
- Permission controller handlers for list and get routes.

## Routes

- `GET /api/v1/users`
- `POST /api/v1/users`
- `GET /api/v1/users/:id`
- `PATCH /api/v1/users/:id`
- `GET /api/v1/roles`
- `POST /api/v1/roles`
- `GET /api/v1/roles/:id`
- `PATCH /api/v1/roles/:id`
- `GET /api/v1/permissions`
- `GET /api/v1/permissions/:id`
- `GET /api/v1/roles/:id/permissions`
- `POST /api/v1/roles/:id/permissions`
- `DELETE /api/v1/roles/:id/permissions/:permissionId`
- `GET /api/v1/users/:id/roles`
- `POST /api/v1/users/:id/roles`
- `DELETE /api/v1/users/:id/roles/:roleId`

## Validation

- User, role, permission, and assignment payloads reject unknown fields.
- Email uniqueness is enforced within organization after normalization to lowercase.
- Role organization is immutable.
- Parent existence and tenancy hierarchy are validated before assignment.
- Duplicate role codes, permission-role pairs, and user-role-scope assignments are rejected.

## Capability model

- The backend stores stable capability codes like `users.read.organization`.
- The model is compatible with future `can(domain, action, scope?)` evaluation.
- Authorization enforcement is intentionally not implemented yet.

## Tenancy validation

- User and role records are organization-scoped.
- Role assignments are checked against organization, workspace, restaurant, and outlet ownership chains.
- Cross-organization assignments are rejected.

## OpenAPI

- Added path coverage for users, roles, permissions, user roles, and role permissions.
- Added schemas for the five core access entities.

## Tests

- Unit coverage for user, role, permission, role-permission, and user-role use cases.
- Duplicate assignment behavior is covered.
- Cross-organization role assignment is covered.
- Route fallback is covered when the database is disabled.

## PostgreSQL verification

- No live PostgreSQL instance was used in this environment.
- The module compiles and the test suite passes without a configured database.

## Frontend contract compatibility

- The backend exposes the access-control resource groups expected by the existing Angular users/roles/permission matrix UI.
- The frontend can continue to use mock data until the API client is wired up later.

## Commands executed

- `npm run server:build`
- `npm run server:test`

## Build results

- Backend TypeScript build succeeded.
- Backend tests passed.

## Test results

- 7 backend test suites passed.
- 24 backend tests passed.

## Warnings/errors

- No live PostgreSQL integration run was available in this environment.
- The access-control route fallback was verified, but the CRUD endpoints were not exercised against a live database here.

## Limitations

- Authentication does not exist yet.
- Passwords do not exist yet.
- Login/JWT/refresh tokens/sessions are not implemented.
- Authorization enforcement middleware is not implemented.
- Redis, RabbitMQ, WebSockets, and Module Federation are not implemented.

## Explicit non-implementation

- authentication: not implemented
- passwords: not implemented
- JWT: not implemented
- OAuth: not implemented
- RBAC enforcement: not implemented
- Redis: not implemented
- RabbitMQ: not implemented
- WebSockets: not implemented
- Module Federation: not implemented

## Recommended next step

Use the access-control domain as the backend foundation for later authentication and permission enforcement work.
