# Notifications Architecture

## Scope

The Notifications module stores and manages in-app notification and operational-alert state. External delivery providers, WebSockets, RabbitMQ consumers, Redis pub/sub, email, SMS, WhatsApp, push delivery, and frontend notification UI are intentionally outside Prompt 038.

## Domain Model

`Notification` is an immutable-at-delivery tenant-scoped message with organization, workspace, restaurant, optional outlet, optional direct recipient, controlled type/category/severity, active/revoked base status, title/message, expiration, action path, safe JSON metadata, creator, and timestamps.

`NotificationRecipient` stores per-user `UNREAD`, `READ`, or `DISMISSED` state. Bulk targeting creates one base notification and one recipient-state row per user. Shared restaurant/outlet notifications have no direct recipient and can be independently read/dismissed by each visible user. A unique `(notification_id, user_id)` constraint prevents duplicate state. A composite notification/restaurant foreign key protects tenant identity.

`NotificationIdempotencyKey` stores the actor-scoped SHA-256 payload hash and created notification IDs in the same transaction as notification, recipient, and audit changes.

## Catalog

Supported types are `LOW_STOCK`, `OUT_OF_STOCK`, `ORDER_DELAYED`, `ORDER_CANCELLED`, `KOT_DELAYED`, `PAYMENT_FAILED`, `PAYMENT_REFUND`, `PURCHASE_ORDER_PENDING`, `PURCHASE_ORDER_APPROVED`, `PURCHASE_ORDER_REJECTED`, `GOODS_RECEIPT_POSTED`, `CUSTOMER_FEEDBACK`, `LOYALTY_EVENT`, `SYSTEM_ALERT`, and `SECURITY_ALERT`.

Each type maps to one controlled category. Default severities are defined by type; callers may select another supported severity. Unknown types/categories and mismatched combinations are rejected.

## Visibility and Tenant Isolation

All notifications are owned by `Organization → Workspace → Restaurant → optional Outlet`. Authenticated JWT context is authoritative; client body/query/context headers cannot widen scope. Direct notifications are visible to their recipient. Shared restaurant-wide notifications require restaurant-level notification read permission. Outlet notifications require an outlet the existing centralized authorization service permits for the authenticated user. Outlet-only users select their authorized outlet via request context; the selected outlet is checked against their role assignment, not trusted from the header. Creation is authorized against the validated payload's target outlet, or against the restaurant for restaurant-wide notifications. Database queries additionally constrain organization, workspace, and restaurant IDs.

The route layer uses existing authentication and centralized `notifications` capabilities. It does not introduce notification-specific permission middleware.

## Lifecycle and Read State

The base notification has `ACTIVE` or `REVOKED` status. The active feed excludes revoked and expired notifications; expired rows remain stored. Expiration is checked at query time and has no scheduler.

Per-user state transitions are `UNREAD → READ`, `UNREAD → DISMISSED`, and `READ → DISMISSED`. Repeated read/dismiss calls are idempotent. `DISMISSED` is terminal. The default feed hides dismissed items; `status=DISMISSED` retrieves them while they remain visible to the user.

## API and Pagination

Routes are under `/api/v1/notifications`: list, detail, create, bulk create, read, dismiss, read-all, and unread-count. List responses use `{ items, pagination }` with page, pageSize, total, and totalPages; page size is capped at 100. Ordering is `created_at DESC, id DESC` for stable page boundaries. Unread counts are per user and severity, with optional authorized outlet filtering.

Action URLs are application-relative paths only. Metadata must be JSON-safe and is recursively stripped of known credential/token keys before persistence.

## Idempotency, Transactions, and Audit

Creation requires `Idempotency-Key`. The same key/payload replays the original created notification IDs; reusing a key with another actor/payload conflicts. Bulk creation deduplicates and sorts recipient IDs before hashing and insertion, so recipient ordering does not change replay behavior. Concurrent duplicate submissions rely on the restaurant/key unique constraint and fixed-length SHA-256 hashes.

Base notification, recipient rows, idempotency record, and successful audit event are written in one PostgreSQL transaction. A test-only failure seam is enabled only when `NODE_ENV=test`, `NOTIFICATIONS_RUNTIME=1`, and `NOTIFICATIONS_FORCE_CREATE_FAILURE=1`; it runs after notification rows are created but before transaction commit to prove rollback.

Successful create/bulk/read/dismiss/read-all actions use centralized audit. Authorization denials use the existing `AUTHORIZATION_DENIED` policy. Sensitive metadata keys, including separator and case variants of password, credential, token, JWT, and secret keys, are removed recursively before persistence.

## Database and Indexes

Migration `015-create-notifications` creates notifications, per-user recipients, and idempotency tables. Feed indexes support restaurant/direct-recipient/outlet scopes and deterministic created-time ordering; separate indexes support expiration and user-state lookups. Schema changes use the migration runner; `sequelize.sync()` is not used.
