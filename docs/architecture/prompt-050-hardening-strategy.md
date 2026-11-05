# Prompt 050 Hardening Strategy

## Scope

This checkpoint hardens the parked workforce-performance (041), expenses and
cash (042), feedback (043), CRM engagement (044), stored-value (045), and
realtime (047) domains. It also regression-checks tenancy, access,
authentication, authorization, audit, restaurant administration, catalog,
orders, kitchen, inventory, procurement, payments, online ordering, customers,
loyalty, reporting, notifications, integration events (046), Redis (048), and
platform readiness (049).

This is an acceptance and stabilization phase, not a new business domain.
RabbitMQ, Module Federation, external payment and notification providers, and
external delivery adapters remain out of scope.

## Fixture hierarchy

Use an isolated fixture tree for each PostgreSQL acceptance run:

```text
Organization A
  -> Workspace A
    -> Restaurant A
      -> Outlet A
      -> Outlet B

Organization B
  -> Workspace B
    -> Restaurant B
      -> Outlet C
```

Create the minimum roles and capability assignments supported by the current
authorization model. Include a restaurant administrator, an outlet-scoped
user, a restricted user, an inactive user, a user from another restaurant,
and a user from another organization. Add a platform/organization
administrator only if the existing capability catalog provides that scope;
do not create roles to make a test pass.

Use generated identifiers, unique fixture labels, test-only signing keys, and
synthetic personal data. Do not use production accounts, tokens, payment data,
or credentials. Keep fixtures deterministic in their state and expected
outcomes while using unique IDs to prevent collisions between concurrent test
runs.

## Acceptance strategy

Prefer Supertest requests against `createApp` and a live PostgreSQL schema for
authorization, tenant/outlet isolation, financial state, audit, transaction,
and idempotency assertions. Direct service tests supplement the HTTP tests but
do not substitute for them. At each protected endpoint, exercise absent,
malformed, expired, and invalid-signature tokens; inactive users; missing
capabilities; correct scope; incorrect restaurant/workspace/organization;
context-header manipulation; and outlet mismatch where applicable.

For every failure assertion, verify both the HTTP response and persisted state.
Use PostgreSQL assertions for ledger sums, unique constraints, counters,
foreign keys, snapshot uniqueness, and rollback. Run at least ten concurrent
requests against commands that claim concurrency protection and assert their
logical outcome as well as row-level state.

Do not manufacture events to satisfy acceptance. Verify delivery only for
events produced by the integration layer; record channels with no producer as
supported-but-not-emitted. Treat process-local event delivery as non-durable.

## Test isolation and database strategy

Critical acceptance suites use a dedicated, fresh PostgreSQL database, never a
production database or an existing developer database. Apply all migrations
up, inspect the resulting schema and migration ledger, and test down/up on a
disposable database where the migration is reversible. Do not run a destructive
down migration against a shared database.

Each suite must own its fixture namespace and cleanup. A runtime suite should
either create/tear down an isolated database or use a uniquely named,
pre-created acceptance database whose contents are never reused as a clean
baseline. If the test process cannot authenticate to PostgreSQL or Redis,
mark runtime verification blocked; do not silently substitute mocks.

## Authentication and tenant fixtures

Issue access and refresh tokens through the project token service using
test-only secrets. Persist active sessions for authenticated fixtures and
separately create revoked/expired sessions and inactive users. Bind each
user to explicit role assignments and capability grants in the database.
Context headers select requested scope; they are not authorization grants.
Assert the domain query itself is constrained to the authorized tenant and
outlet, rather than relying only on route middleware responses.

## Outlet and concurrency strategy

Use two outlets within Restaurant A plus Outlet C in Restaurant B. Place
records at restaurant and outlet scope where supported. Exercise both the
outlet user's allowed outlet and the adjacent outlet, including reports,
notifications, and realtime subscriptions.

Use a synchronized start barrier for ten or more concurrent operations. Check
database uniqueness and resulting state, not just response codes. Verify
idempotency with same key/same payload, same key/changed payload, a different
key, and concurrent same-key requests. Capture the documented conflict/replay
behavior for each command rather than assuming all middleware behaves alike.

## Rollback and failure injection

Inject failures only in test processes through dependency adapters or
test-only hooks. Do not add a production route, environment flag, or request
parameter that lets callers trigger failures. Inject failures at transaction,
audit, idempotency completion, ledger, snapshot, event handler, Redis, and
WebSocket delivery boundaries. Verify business rows, counters, ledgers,
idempotency records, audit outcome, and emitted events after rollback.

Keep thrown failures visible to the test runner. For event-handler failure,
verify the committed transaction remains committed, other handlers continue,
and the failure is observable rather than reported as total success.

## Audit verification

For successful and denied commands, query persisted audit records and compare
actor, action, resource, tenant, restaurant/outlet scope, result, request and
correlation identifiers, and sanitized metadata. Check that secret values,
raw gift-card codes, private/public customer data, and credentials are absent.
An audit assertion is not satisfied by checking only that an audit service was
called.

## OpenAPI verification

Build the OpenAPI document from the runtime generator and compare documented
paths, methods, authentication, parameters, request/response envelopes, and
error responses against registered routes and validators. Keep the generated
runtime contract as source of truth. Do not edit a static contract solely to
make a parity test pass.

## WebSocket and event strategy

Start the real HTTP server and attach the actual WebSocket gateway. Connect
multiple clients using the supported subprotocol and bearer-token convention.
Exercise authorized and unauthorized tenant/outlet scopes, context
manipulation, duplicate subscribe/unsubscribe, malformed and oversized
messages, ping/pong, heartbeat expiry, token/session revocation, reconnect,
and socket/network cleanup.

Publish only real domain events through the integration runtime. Verify
`ORDER_PLACED` and `ORDER_STATUS_CHANGED` delivery where those producers are
active. Test handler isolation and ensure closed clients no longer receive
events or retain subscriptions.

## Redis strategy

Use a dedicated Redis test instance/database or isolated key prefix. Assert
cache key tenant separation, serialization, TTL and invalidation; idempotency
ownership/replay/conflict/cleanup; lock ownership/expiry; exact configured
rate limits; and documented behavior during Redis outage. Do not treat an
unreachable Redis service as a passing degradation test.

## Readiness criteria

The integration gate is satisfied only when critical authentication,
authorization, tenant/outlet isolation, financial consistency, transaction
rollback, concurrency, idempotency, audit, OpenAPI, PostgreSQL integrity,
Redis, WebSocket, integration-event, security, and regression evidence is
recorded. Platform-level checks also require Docker acceptance and Linux
SIGTERM/SIGINT evidence. Unknown behavior is PARTIAL, not GREEN; unresolved
RED findings prevent the frontend integration gate.

## Current evidence boundary

The default backend test command is `npm run server:test`. It runs the
unit/route suites, but PostgreSQL and Redis acceptance suites are opt-in via
runtime environment flags. A passing default run therefore does not establish
the end-to-end acceptance above. See
[`prompt-050-deferred-items.md`](./prompt-050-deferred-items.md) and
[`backend-api-integration-readiness.md`](./backend-api-integration-readiness.md)
for the evidence and remaining gaps from this checkpoint.
