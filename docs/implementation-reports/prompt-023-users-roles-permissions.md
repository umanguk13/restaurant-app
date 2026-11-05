# Prompt 023 - Users, Roles & Permissions Domain

**Status:** COMPLETE

## Summary

Prompt 023 implemented the access-control backend domain for Users, Roles, Permissions, UserRoleAssignments, and RolePermissions. The module builds on the tenancy hierarchy from Prompt 022 and adds a capability-oriented authorization foundation without introducing authentication or enforcement middleware.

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
- Permission rows are seeded as system-defined capabilities.
- Uniqueness is enforced for user email per organization, role code per organization, permission code globally, user-role-scope assignments, and role-permission pairs.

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

- User controllers for list, create, get, update, and assignment endpoints.
- Role controllers for list, create, get, update, and permission assignment endpoints.
- Permission controllers for list and get endpoints.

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

- Unknown fields are rejected.
- Email uniqueness is enforced within organization after lowercasing.
- Role organization is immutable through the update API.
- Parent existence and tenancy hierarchy are validated before scoped assignments.
- Duplicate role codes, permission-role links, and user-role-scope assignments are rejected.

## Capability model

- Stable permission codes are seeded with a `domain.action.scope` format.
- The backend now has a normalized capability representation ready for a later `can(domain, action, scope?)` implementation.

## Tenancy validation

- User and role records are organization-scoped.
- Assignments are validated against organization, workspace, restaurant, and outlet hierarchy.
- Cross-organization assignments are rejected.

## OpenAPI

- Added path coverage for users, roles, permissions, user roles, and role permissions.
- Added schemas for the core access entities.

## Tests

- Unit tests for user, role, permission, role-permission, and user-role use cases.
- Route fallback test when the database is disabled.

## PostgreSQL verification

- No live PostgreSQL instance was used in this environment.
- The implementation was validated through TypeScript compilation and automated tests without a configured database.

## Frontend contract compatibility

- The backend exposes the access-control resources expected by the existing Angular users, roles, and permission matrix screens.
- The frontend mock layer remains unchanged.

## Commands executed

- `npm run server:build`
- `npm run server:test`

## Build results

- Backend TypeScript build succeeded.
- Backend tests passed.

## Test results

- 7 test suites passed.
- 24 tests passed.

## Warnings/errors

- No live PostgreSQL integration run was available.
- CRUD endpoints were not exercised against a live database in this environment.

## Limitations

- Authentication is not implemented.
- Passwords are not implemented.
- Login, JWT, refresh tokens, and sessions are not implemented.
- Authorization enforcement middleware is not implemented.
- Redis, RabbitMQ, WebSockets, and Module Federation are not implemented.

## Recommended next step

Use the access-control domain as the foundation for later authentication and permission enforcement work.
