# Access Control Domain

The access-control domain is the backend foundation for users, roles, permissions, scoped role assignments, and role-permission mappings.

## Core model

- User
- Role
- Permission
- UserRoleAssignment
- RolePermission

## Capability model

The backend represents capabilities as normalized permissions with:

- `domain`
- `action`
- `scope`
- stable `code`

The initial stable code format used in the backend is `domain.action.scope`, such as `users.read.organization`.

This keeps the model compatible with the future `can(domain, action, scope?)` evaluation contract while avoiding authorization enforcement in this prompt.

## Tenancy rules

- Users belong to exactly one organization.
- Roles belong to exactly one organization.
- Permission definitions are global system capabilities.
- Role assignments are scoped to one of: organization, workspace, restaurant, or outlet.
- Role permissions are normalized and unique per role-permission pair.
- User email uniqueness is enforced within an organization after normalization to lowercase.

## Scope resolution

Role assignments are validated against the tenancy hierarchy before persistence.

- Organization scope resolves directly to an organization.
- Workspace scope resolves to its parent organization.
- Restaurant scope resolves through its parent workspace and organization.
- Outlet scope resolves through its parent restaurant, workspace, and organization.

Cross-organization assignments are rejected.

## System-defined permissions

Permissions are read-only from the API surface in this prompt. The backend seeds a minimal foundational catalog for the current contract rather than exposing arbitrary capability creation.

## Authentication boundary

- User entities exist.
- Passwords do not exist yet.
- Login does not exist.
- JWT does not exist.
- Refresh tokens do not exist.
- Sessions do not exist.
- Authorization enforcement middleware does not exist yet.

This domain only creates the data model and application foundation required for later authentication and enforcement work.
