# Prompt 026 - Audit Logging, Security Activity & Change History Backend

**Status:** Complete

## Architecture

Prompt 026 added a centralized audit trail that records authentication events, authorization denials, access-control mutations, and tenancy changes. The audit layer stays separate from authorization and is treated as append-only history rather than a business-write dependency.

## Audit model

- Audit entries capture tenant scope, actor context, request context, action, domain, resource, status, and before/after snapshots.
- Scope is stored explicitly so audit reads can be authorized against the correct organization, workspace, restaurant, or outlet boundary.
- The repository persists audit logs with JSONB metadata and state snapshots.

## Sanitization and safety

- Sensitive fields are stripped from audit metadata and snapshots before persistence.
- Metadata must be an object.
- Snapshot and metadata payloads are size-limited.
- Audit persistence is best-effort so primary application flows are not blocked when audit storage is unavailable.

## Event coverage

- Authentication events: login, login failure, refresh, logout, password change.
- Access-control events: user, role, permission, and assignment changes.
- Tenancy events: organization, workspace, restaurant, and outlet changes.
- Authorization denials: failed capability checks captured in middleware.

## Query and access control

- Added audit list and detail APIs.
- Added query filters for tenant scope, actor, action, domain, resource, request id, status, and date range.
- Audit list and detail access are protected by scoped authorization.

## OpenAPI and documentation

- Documented the audit endpoints in OpenAPI.
- Added an architecture note describing the audit model, sanitization, reliability model, and security posture.

## Validation

- `npm run server:build`
- `npm run server:test`
- `npm run build:client`

## Results

- Backend build passed.
- Backend tests passed.
- Client build passed.

## Known limitations

- Audit writes remain best-effort rather than transactional hard-fail behavior.
- The current implementation focuses on backend activity and does not add a UI for browsing audit history.
