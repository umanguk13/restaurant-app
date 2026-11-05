# Users, Roles & Permissions UX

## Objective

The routed Users and Roles workspaces use the access API as their source of truth for users, roles, role assignments, permission mappings, and effective permissions.

## Scope model

The UI keeps these concerns separate:

- Authentication: who the user is and whether the session is valid
- Authorization: what actions are allowed
- Context / scope: organization, workspace, restaurant, and outlet limits

The backend remains authoritative for every operation. Frontend capability checks do not grant access.

## Users workspace

The `/users` routes provide:

- API-backed search, status filtering, and pagination.
- Local user creation, edit, and activation/deactivation.
- A clear `INVITED` state when a user is created without a password; no invitation email is claimed or sent.
- User role assignment and removal at the currently authorized organization/workspace/restaurant/outlet context.
- Role assignments and server-resolved effective permissions in the user detail view.

## Roles workspace

The `/roles` routes provide:

- API-backed role search/listing, detail, creation, and metadata/status updates.
- Permission catalog loading and grouping by domain/resource, with role-permission mapping.
- Organization-owned role definitions and explicit scope visibility on user assignments.
- Protection for the `INITIAL_ADMIN` role and its permission mappings.

## Permission model

Permissions are loaded from the API catalog. The catalog is read-only through this module; role-permission assignments are persisted through the access API. Effective user permissions are resolved by the backend per assigned scope.

## Effective access preview

Mutations show loading/error states, prevent duplicate saves, confirm sensitive changes, and refresh effective permission state. Context changes clear prior user/role data before loading the new scope.

## Profile integration

The `/profile` route is preserved and extended to show the current user’s access summary without duplicating the full user-management workspace.

## Future authorization architecture

Backend enforcement includes:

- authentication
- identity validation
- authorization checks
- scope checks
- resource ownership
- audit logging

The frontend is only responsible for UX visibility and guidance.

## Known limitations

- User and role definition CRUD is organization-administrator-only. Restaurant/outlet administrators cannot manage only the users assigned within those scopes through the current routes.
- Role scope is represented by user-role assignments; roles do not carry a persisted scope of their own.
- Invitation email delivery is not implemented. Permission catalog CRUD is also not exposed.
- Permission mapping is performed as individual API mutations. If one mutation in a multi-permission save fails, the UI reloads and displays the saved role's actual server state; the operation is not an all-or-nothing transaction.
- Disposable PostgreSQL tenant-isolation and authenticated-browser role-change/revocation evidence is still required before acceptance.

## Non-goals

This module does not introduce another identity model, invitation delivery, role-local scope, or permission catalog CRUD.
