# Integration Layer

## Purpose

The integration module provides a small, explicit boundary for cross-domain events and API contract references. Domain modules remain the owners of their state and APIs. The integration layer does not become a shared business-logic module and does not mutate another domain's records.

## Current Runtime

`server/src/modules/integration/domain/events.ts` owns versioned event definitions and validates the event envelope, tenant/request context, metadata, and event-specific payload. Producers create events through `createDomainEvent`; the publisher validates them again before dispatch.

`server/src/modules/integration/application/dispatcher.ts` provides `IntegrationEventPublisher` and `InProcessEventPublisher`. Registered handlers run sequentially in registration order. A handler failure is logged, returned in `DispatchResult`, and does not prevent later handlers from running. Successful deliveries are deduplicated by handler name and event ID within the current process.

The API composition root creates one runtime and injects its publisher into Orders. Order placement and status-transition events are emitted only after their Sequelize transaction resolves. Other domains are not producers in this foundation cycle. The current handlers are observational log handlers only; no downstream business mutations are registered.

## Context and Security

The request context includes request ID, correlation ID, and normalized organization/workspace/restaurant/outlet scope. `X-Correlation-Id` accepts 1-128 ASCII letters, digits, `.`, `_`, `:`, or `-`; when absent, the server generates a UUID and echoes it. Correlation is tracing metadata and never selects or changes tenant scope.

`GET /integration/health` and `GET /integration/events/catalog` require authentication and the scoped `integration-diagnostics.READ.RESTAURANT` capability. The capability is seeded by migration 027 and is not assigned to roles by default. The diagnostics response reports catalog/handler counts, publisher mode, and process-local publish, handled, and failure counters.

## Delivery Guarantees and Limits

The domain-event publisher described above is synchronous and in-process. It has no durable queue, outbox, or cross-process delivery. Process-local deduplication is lost on restart and its key set grows for the lifetime of the process. A process crash after a database commit and before dispatch can lose a domain event. Aggregator webhooks have a separate PostgreSQL event ledger and retry path described below; this does not make the general domain-event publisher durable.

The publisher does not roll back a committed domain transaction when a handler fails. Failures are observable in logs, dispatch results, and diagnostics. The event is not automatically retried; a later explicit republish can retry failed handler delivery while successful handlers remain deduplicated in that process.

No RabbitMQ, Redis event broker, WebSockets, external provider, Module Federation, or micro-frontend runtime is required or configured by this layer.

## Redis Boundary

Redis is an optional infrastructure service, not part of the event publisher contract and not a durable event broker. Cache, distributed idempotency, rate limits, short locks, and temporary state are exposed through infrastructure interfaces in `server/src/infrastructure/redis/`; integration/domain modules must not import the Redis client. PostgreSQL remains authoritative, and a Redis outage must never be represented as successful distributed coordination. Current Prompt 046 event definitions include no settings-changed event, so settings cache invalidation occurs after the PostgreSQL write rather than through a fabricated integration event. Redis is not used for Prompt 047 cross-instance WebSocket fanout.

## Extension Rules

1. Add an event definition with a new version when its payload contract changes incompatibly.
2. Keep events factual and domain-owned; do not publish commands disguised as events.
3. Register handlers explicitly in the integration runtime and keep consumers idempotent.
4. Include tenant lineage, request/correlation identity, source, and causation where known.
5. Do not publish until the producing transaction has committed.
6. Add protected diagnostics and OpenAPI coverage when extending operational controls.
7. Introduce durable delivery before making a cross-domain workflow depend on event delivery.

## Delivery Aggregator Foundation (Prompts 070-071)

The provider-neutral boundary is in `modules/integration/domain/aggregators.ts` and `application/aggregator-webhooks.ts`. It defines typed provider/mapping/event states, a capability-discovering adapter contract, raw-body webhook verification, canonical order normalization, safe error classification, and an Orders ingress port. The normalized input is deliberately limited to an existing order type and catalog menu-item/modifier IDs with quantities. Provider prices, discounts, tax, payment, customer details, tenant IDs, and outlet IDs are not accepted from provider payloads; the mapped tenant scope is used instead.

Migration 034 creates restaurant/outlet-scoped `aggregator_integrations` and durable `aggregator_external_events` records. `(integration_id, external_event_id)` is unique in PostgreSQL, and event claiming is an atomic status update. The ledger retains a SHA-256 payload digest and, only while work is pending/retryable, the validated normalized order needed for restart-safe retries. It never persists the raw provider payload. Successful and terminally invalid orders clear normalized data. Retry attempts are capped at five with bounded exponential delay; stale `PROCESSING` claims become eligible after five minutes. Migration 035 adds a partial unique index for restaurant-wide Orders idempotency keys whose outlet is `NULL`.

The ingress is now wired to the existing Orders use case. It derives restaurant/outlet scope from the persisted enabled mapping rather than provider input, and records a `SYSTEM` actor with aggregator integration/provider/event attribution. A deterministic idempotency key is used for delivery replays; when concurrent inserts race, the losing transaction reloads the canonical Order and verifies its request hash before returning it. This provides idempotent replay, not an exactly-once delivery guarantee. The accepted order is created in `DRAFT`; the aggregator path does not directly create Kitchen/KOT work.

The supported continuation is staff-mediated: an authorized `orders.PLACE.OUTLET` request uses the existing placement use case to validate active menu items, availability/pricing, modifiers, and totals before moving the Order from `DRAFT` to `PLACED`. Confirmation is a separate authorized transition; confirming a `DRAFT` is invalid. Kitchen work is also separate: an authorized KOT creation request requires an eligible non-`DRAFT` Order and matching kitchen/station context. The current `ORDER_PLACED` integration handlers are observational only, so there is no automatic Order-to-Kitchen consumer or direct KOT creation from aggregator ingress.

Restaurant-scoped mapping administration uses `aggregator-integrations.READ/CREATE/UPDATE.RESTAURANT`; event inspection and retry use `aggregator-events.READ/UPDATE.RESTAURANT`. Migration 034 seeds these capabilities without assigning them to any role. API responses omit credential references and expose only `credentialConfigured`. No secret manager/credential resolver is configured in the current repository, so the REST API deliberately rejects credential-reference input and refuses to enable mappings; the nullable database field is reserved until a supported resolver contract exists. New mappings are disabled, and no mapping can establish provider connectivity.

`POST /integration/aggregators/webhooks/{provider}/{accountReference}` is unauthenticated by design for partner callbacks and capped at 256 KiB. It is configured for an IP-based limit of 60 requests per minute only when distributed rate limits are enabled; the repository default disables that feature. The JSON parser captures raw bytes only for this route. The adapter must verify those bytes before event identity is parsed, and the account reference is resolved to a persisted mapping; body-supplied tenant scope is ignored. The default runtime has no live provider adapter, so it fails closed rather than accepting unverified events.

An opt-in sequential polling worker processes bounded due/recovered event batches using the same atomic event claim as manual processing. It is disabled by default; `AGGREGATOR_RETRY_WORKER_ENABLED`, `AGGREGATOR_RETRY_POLL_INTERVAL_MS` (1,000-60,000 ms), and `AGGREGATOR_RETRY_BATCH_SIZE` (1-100) configure it. The worker only starts when a runtime has an explicitly supplied adapter, and the repository currently supplies no production adapter. It is not a substitute for multi-process queue coordination beyond the database claim.

The protected Angular operations screen provides paginated mapping and event visibility, disabled mapping creation, supported metadata updates, disable-only behavior, and eligible manual retry controls. It does not expose credential values or offer provider activation. Capabilities are `aggregator-integrations.READ/CREATE/UPDATE.RESTAURANT` and `aggregator-events.READ/UPDATE.RESTAURANT`; migration 034 seeds these without assigning them to any role.

Zomato and Swiggy entries remain discovery placeholders with `CONTRACT_PENDING` and all operation capabilities false. Official webhook signatures, timestamp/replay policies, event identities, payloads, account setup, credentials, item mapping, and partner order lifecycle semantics are not available in this repository. Consequently, no provider-compatible adapter/signature algorithm, credential resolver, or live integration is claimed. PostgreSQL acceptance covers a synthetic verified event through Orders persistence and authorized retrieval, including audit attribution and duplicate replay; it does not establish live provider compatibility or downstream Kitchen/KOT processing.
