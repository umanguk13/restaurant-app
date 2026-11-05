# Audit Logging

The audit layer records security and administrative activity as an append-only trail. It is intentionally separate from authorization: authorization decides whether a request may proceed, while audit logging records what happened, who did it, and in which tenant scope.

## Audit model

Each audit record captures:

- organization, workspace, restaurant, and outlet context
- actor type, actor user, and session context
- request id, IP address, and user agent
- action, domain, resource type, and resource identifier
- scope type and scope identifier
- status, metadata, before state, and after state

The stored trail is append-only. Audit records are not updated in place.

## Sanitization

Audit payloads are sanitized before persistence:

- sensitive keys such as passwords, tokens, secrets, and API keys are removed from metadata and snapshots
- metadata must be a plain object
- before/after snapshots are size-limited to keep the log bounded

This keeps the audit trail useful without leaking credentials or oversized payloads.

## Event coverage

The backend currently records audit events for:

- authentication: login, login failure, refresh, logout, password change
- access control: user, role, permission, and assignment mutations
- tenancy: organization, workspace, restaurant, and outlet mutations
- authorization denials: capability failures when the authorization middleware rejects a request
- catalog: menu, category, item, tax category, modifier group, modifier, price, availability, and modifier-attachment mutations
- orders: order creation, order updates, order placement, order confirmation, order cancellation, and order status transitions

## Query model

Audit logs can be queried by tenant scope, actor, action, domain, resource, request id, date range, and pagination. The detail endpoint applies authorization checks so the caller can only read audit records within an allowed scope.

The documented query contract for the audit list endpoint is:

- `organizationId`
- `workspaceId`
- `restaurantId`
- `outletId`
- `actorUserId`
- `domain`
- `action`
- `status`
- `resourceType`
- `resourceId`
- `requestId`
- `fromDate`
- `toDate`
- `page`
- `pageSize`
- `sortBy` (`createdAt`)
- `sortOrder` (`asc` or `desc`)

The canonical OpenAPI schema exposes the audit item as a read-only record with the required fields plus the `scope` alias used by the public API.

## Reliability model

Audit writes are best-effort. When the audit persistence layer is unavailable, the primary request still completes and the failure is only logged. The trail is meant to capture security evidence without becoming a hard dependency for normal business flows.

## Route surface

- `GET /api/v1/audit-logs`
- `GET /api/v1/audit-logs/:id`

## Security model

Audit access uses scoped authorization. The list endpoint requires the `audit.read.*` capability aligned with the requested scope, and the detail endpoint verifies the returned record before exposing it.

The audit endpoints are bearer-authenticated and remain read-only. Audit writes happen only through application and middleware paths that emit security or change-history events.

## Restaurant Administration Events

Restaurant administration settings mutations are audited through the existing audit service.

- settings reads are protected by authorization but are not themselves audit mutations
- settings creates and updates record `CREATE`, `UPDATE`, or `CONFIG_CHANGED` events as appropriate
- the audit payload preserves tenant context, actor identity, request id, resource type, resource id, and before/after state
- catalog mutations use the same audit service and preserve the same tenant/actor/request metadata

The catalog audit coverage verified in this pass includes create, update, and configuration-change style mutations for menus, categories, items, tax categories, modifier groups, modifiers, prices, availability, and modifier attachments.
