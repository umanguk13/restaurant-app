# Prompt 046: Platform Integration Foundation

**Status: COMPLETE for the requested in-process integration foundation.** This does not claim durable or distributed event delivery.

## Implemented

- Added a versioned domain-event catalog with validated event envelope, request/tenant context, metadata, and payload contracts for `ORDER_PLACED` and `ORDER_STATUS_CHANGED`.
- Added an explicit, sequential in-process publisher with per-handler failure isolation, process-local successful-delivery deduplication, structured logs, and publish/handled/failure diagnostics.
- Wired order placement and status transitions to publish only after the Sequelize transaction resolves. Event scope is taken from the persisted order; actor, request, and correlation identity are passed from the trusted request context.
- Added correlation ID validation and propagation. The server generates and echoes a UUID when `X-Correlation-Id` is omitted; it does not influence tenant selection.
- Added protected `GET /integration/health` and `GET /integration/events/catalog` routes, the restaurant-scoped `integration-diagnostics.READ` capability, migration 027, and OpenAPI definitions.
- Added an explicit API contract registry referencing existing domain API families and ownership boundaries.
- Added architecture and event catalog documentation at `docs/architecture/integration-layer.md` and `docs/architecture/domain-event-catalog.md`.
- No changes were made to parked Prompts 041–045 domain behavior. No RabbitMQ, Redis, WebSockets, external providers, Module Federation, or micro-frontend runtime was added.

## Verification

- `npm run server:build`: PASS.
- `npm run server:test`: PASS, 65 suites passed / 14 skipped; 179 tests passed / 98 skipped. Skipped suites are environment-gated runtime tests.
- `npm run build:client`: PASS. Existing Angular budget warnings remain: initial bundle 779.02 kB against 500 kB, Online Ordering stylesheet 5.22 kB against 5 kB, POS stylesheet 5.07 kB against 5 kB.
- Focused dispatcher, order post-commit/rollback, correlation, OpenAPI, and HTTP auth checks: PASS.
- PostgreSQL HTTP acceptance on isolated database `restaurant_integration_046`: PASS, 2 tests. Authenticated diagnostics with capability succeeds; authenticated diagnostics without capability returns 403; a real order confirmation emits and dispatches one event, with health reporting `publishedCount=1`, `handledCount=1`, `failureCount=0`.
- Fresh migration chain through 027: PASS. Migration 027 down/up: PASS. Final status confirms all migrations 001–027 applied on the isolated database.

## Deliberate Reliability Limits

Delivery is synchronous and process-local. There is no outbox, persistence, automatic retry, cross-process dispatch, or durable idempotency. A process failure after a domain commit but before in-process dispatch can lose that event; deduplication state is lost on restart. Current registered consumers only observe events in structured logs. Any workflow that depends on guaranteed delivery requires durable delivery infrastructure before relying on this publisher.
