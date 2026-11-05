# Prompt 047: Realtime Operations Foundation

**Status: PARTIAL**

The authenticated process-local WebSocket gateway, channel authorization, order delivery, Angular transport service, diagnostics, docs, and base runtime safeguards are implemented. Prompt 047's completion rule requires live KOT, payment, private-notification, stale-heartbeat, and network delivery-failure acceptance as well. Prompt 046 currently emits only order events, so the missing domain flows were not fabricated.

## Implemented

- Standard `ws` WebSocket gateway at `/api/v1/realtime`, attached to the existing Node HTTP server lifecycle with bounded graceful shutdown.
- Authentication reuses the existing access JWT, active user, and persisted session. Organization scope comes from the signed token; restaurant/outlet selections are looked up and verified in PostgreSQL. Tenant headers cannot establish context and mismatches are rejected.
- UUID connection context with tenant hierarchy, session/user identity, role codes, authorized capability codes, correlation ID, client version, token expiry, heartbeat, and connection-local subscriptions.
- Controlled base and outlet channel registry for Orders, Kitchen, Payments, Notifications, Inventory, Procurement, Customers, Loyalty, Feedback, CRM, Workforce, and Stored Value.
- Authorization uses the existing authorization service and current permission domains/scopes. Subscriptions are checked on every request, outlet ownership is constrained to the selected restaurant, and private notification mappings filter by recipient user ID.
- Versioned v1 subscribe/unsubscribe/ping protocol, normalized errors, duplicate-subscription acknowledgements, payload allowlists, frame-size/rate/connection/subscription limits, heartbeat, token/session revocation checks, and per-socket failure isolation.
- Event mappings for all requested domain names. Only the existing Prompt 046 `ORDER_PLACED` and `ORDER_STATUS_CHANGED` events are attached to the publisher. No fake KOT, payment, or notification domain events were added.
- Protected integration health now includes aggregate realtime connection/subscription/delivery counters; no connection or user list is exposed.
- Angular `RealtimeService` reuses the existing AuthService token, emits typed event/error streams, supports channel subscriptions, bounded reconnect/resubscription, tenant/token replacement, auth-session cleanup, and offline pause.
- Protocol and architecture docs: [realtime-protocol.md](../api/realtime-protocol.md) and [realtime.md](../architecture/realtime.md).

## Acceptance Evidence

- PostgreSQL database: `restaurant_realtime_047`.
- Complete migration chain 001–027 up/down/up verified; final migration status is fully applied.
- Real authenticated WebSocket PostgreSQL acceptance: PASS. Missing/invalid token, inactive user, and unconfigured Origin are rejected; authenticated users without Orders or Notifications capabilities are denied; manipulated organization/workspace/restaurant/outlet context is rejected.
- Real order flow: PASS. A committed `PLACED -> CONFIRMED` transition emitted the existing Prompt 046 event; the authorized outlet client received the same event ID/correlation; another outlet and another tenant received no event.
- Outlet-specific channel mismatch, arbitrary channel, sequential and simultaneous duplicate subscribe, unsubscribe, malformed message, and oversized frame (`1009`) checks: PASS. Other clients remained connected after oversized-client closure.
- Heartbeat and revocation: PASS. Authenticated socket remained live across server ping/pong; revoking its PostgreSQL session closed it with policy code `1008` on the next heartbeat.
- Reconnect and cleanup: PASS. New authenticated connection required resubscription; five connect/subscribe/disconnect cycles returned active connections/subscriptions to zero.
- Delivery-failure isolation and payload allowlist: PASS in focused adapter tests using a failed socket send callback. The domain publisher completed and a healthy client still received the event.
- Private notification recipient filtering and payload minimization: PASS at the adapter contract level using a transport fixture. No `NOTIFICATION_CREATED` domain producer currently exists, so this is not a real emitted-event acceptance.
- Channel registry, command protocol, and integration health OpenAPI tests: PASS.
- Angular realtime service: PASS, 5 Jasmine tests covering connect, order event routing, duplicate client handlers/unsubscribe, bounded reconnect/offline behavior, tenant switching, token rotation, and auth-session cleanup.
- Backend regression: PASS, 67 suites passed / 15 skipped; 184 tests passed / 99 skipped. The skipped suites are environment-gated PostgreSQL runtime suites.
- `npm run server:build`: PASS.
- `npm run build:client`: PASS. Existing bundle/style budget warnings remain: initial JS 779.13 kB vs 500 kB budget; Online Ordering stylesheet 5.22 kB vs 5 kB; POS stylesheet 5.07 kB vs 5 kB.

## Critical Gates Not Verified

- KOT created/started/ready/completed/cancelled events cannot be delivered from the current integration publisher because Prompt 046 has no KOT event definitions or producers. Mappings are registered; no Kitchen state machine changes were made.
- Payment captured/failed/refunded events have mappings and safe payload allowlists, but no corresponding Prompt 046 producers or live payment-event acceptance exist.
- Private notification delivery has recipient filtering tests, but there is no real emitted `NOTIFICATION_CREATED` event or two-user PostgreSQL/WebSocket notification workflow.
- A dead network client during an actual simultaneous delivery was not induced; failure isolation is covered with a socket-send failure fixture, not a real transport race.
- Stale non-pong heartbeat timeout and the full simultaneous-connection/subscription race matrix were not separately runtime-tested.

## Limits

The gateway and fanout are process-local. Multiple Node instances do not share events or connections. There is no durable queue, outbox, Redis/RabbitMQ fanout, or exactly-once delivery guarantee. Clients must use REST as the authoritative source for financial state and must resubscribe after reconnect. Module Federation and micro-frontends remain out of scope.

The dependency installation reported 19 npm audit findings (2 moderate, 15 high, 2 critical); those findings were not triaged in this prompt.
