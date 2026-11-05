# Authorization Contract

The frontend authorization model should ask capability questions instead of branching on ad hoc role names.

## Canonical check

```ts
can(domain, action, scope?)
```

Examples:

- `can('orders', 'VIEW')`
- `can('orders', 'EDIT')`
- `can('inventory', 'CREATE')`
- `can('users', 'DELETE')`

## Capability model

The backend access-control domain stores capabilities as normalized `Permission` rows with `domain`, `action`, and `scope` fields, and stable `code` identifiers such as `users.read.organization`.

The backend evaluates these permissions on each authorized request through the shared authorization service and route middleware. The frontend capability service is a visibility and navigation aid only; it is not an enforcement boundary.

## Scope model

Role assignments may be scoped to:

- Organization
- Workspace
- Restaurant
- Outlet

The same user can hold multiple roles across multiple scopes.

## Relationship model

- `User`
- `Role`
- `Permission`
- `UserRoleAssignment`
- `RolePermission`

Permissions should remain normalized and should not be embedded as an unstructured blob on the user record.

## Frontend boundary

This contract defines the frontend capability abstraction. Authorization enforcement now lives in the backend, while the frontend still consumes the same capability shape.

## Identity boundary

Authentication and session handling now live in the backend auth module and remain separate from the capability model above. The auth layer issues access tokens, persists session state, and exposes the authenticated identity to request handling, but it does not decide permissions.

## Audit boundary

Authorization denials are recorded in the audit trail as `AUTHORIZATION_DENIED` events with `DENIED` status. The audit trail remains separate from permission evaluation and does not replace the authorization decision itself.

The audit read endpoints themselves are protected by the same scoped capability model, using the canonical `audit.read.*` permission family.

## User, role, and permission administration

- Users and role definitions belong to an organization. User and role list/detail/metadata routes currently require organization-scoped administration; restaurant and outlet administrators cannot use those routes to manage a subset of organization users.
- `UserRoleAssignment` carries the access scope. Assignments may target an organization, workspace, restaurant, or outlet, and the backend resolves the resource chain to ensure it belongs to the same organization as the user and role.
- A role definition has no independent scope column. Its permissions describe capabilities; the assignment scope limits where those capabilities apply.
- Role-permission mapping requires the acting administrator to hold each permission at the mapping scope. User-role grants also verify the acting administrator can delegate every active permission in the target role at the requested assignment scope.
- The `INITIAL_ADMIN` role and its permissions/assignments are protected from modification or removal. Self-deactivation and deactivation/removal of the last active organization administrator are denied.
- Deactivating a user revokes refresh-token sessions. Authentication and authorization re-check current account and grant state; the frontend capability cache is short-lived (30 seconds) and administration screens explicitly refresh it after mutations.
- User creation without a password creates a local `INVITED` account. No invitation delivery mechanism exists in this module, and the API/UI explicitly state that no email was sent. Active accounts require a password, stored through the existing password hasher.
- The permission catalog is API-readable and permissions can be mapped to roles. There is no permission CRUD endpoint; catalog lifecycle remains managed by the existing permission seed/catalog mechanism.

The access API routes and schemas are documented in the shared OpenAPI document. Unit/controller checks do not substitute for disposable-PostgreSQL tenant-isolation and authenticated-browser acceptance.

## Restaurant Administration

The restaurant-admin settings routes use the same capability model and scope enforcement as the rest of the backend.

- restaurant settings require `settings.read.restaurant` or `settings.update.restaurant` capability families
- outlet settings require `settings.read.outlet` or `settings.update.outlet` capability families
- authorization is resolved against the requested tenant resource, not against a role name
- cross-tenant access is denied by the existing scope chain

The persistent settings module applies the same checks to the requested Organization, Workspace, Restaurant, or Outlet scope. Its allow-listed ordering availability settings are resolved through the full ancestor chain, and an inherited `false` cannot be re-enabled by a lower-scope administrator. Online-ordering session creation and public session resolution enforce the restriction server-side in addition to the pre-existing restaurant/outlet settings checks. See [settings configuration](./settings-configuration.md).

## Catalog capabilities

The catalog module uses the existing permission catalog and capability naming convention.

- `menu.read.restaurant`, `menu.create.restaurant`, `menu.update.restaurant`, `menu.delete.restaurant`
- `menu-categories.read.restaurant`, `menu-categories.create.restaurant`, `menu-categories.update.restaurant`, `menu-categories.delete.restaurant`
- `menu-items.read.restaurant`, `menu-items.create.restaurant`, `menu-items.update.restaurant`, `menu-items.delete.restaurant`
- `menu-item-prices.read.restaurant`, `menu-item-prices.create.restaurant`, `menu-item-prices.update.restaurant`, `menu-item-prices.delete.restaurant`
- `menu-item-availability.read.restaurant`, `menu-item-availability.update.restaurant`
- `tax-categories.read.restaurant`, `tax-categories.create.restaurant`, `tax-categories.update.restaurant`, `tax-categories.delete.restaurant`
- `modifier-groups.read.restaurant`, `modifier-groups.create.restaurant`, `modifier-groups.update.restaurant`, `modifier-groups.delete.restaurant`
- `modifiers.read.restaurant`, `modifiers.create.restaurant`, `modifiers.update.restaurant`, `modifiers.delete.restaurant`

Catalog access is still enforced through the existing middleware and scoped restaurant resolution.

The catalog OpenAPI document uses bearer authentication in the shared security scheme and relies on the same middleware for the actual 400, 401, 403, and 409 outcomes.

## Order capabilities

The orders module uses the same permission model and adds the lifecycle-specific action family below:

- `orders.read.restaurant`, `orders.create.restaurant`, `orders.update.restaurant`, `orders.place.restaurant`, `orders.confirm.restaurant`, `orders.cancel.restaurant`, `orders.status.restaurant`
- `orders.read.outlet`, `orders.create.outlet`, `orders.update.outlet`, `orders.place.outlet`, `orders.confirm.outlet`, `orders.cancel.outlet`, `orders.status.outlet`

Order access is resolved against the requested restaurant or outlet scope and then evaluated through the same middleware contract as the other modules.