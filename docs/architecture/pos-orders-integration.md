# POS and Orders Integration

The Angular point-of-sale feature in `client/src/app/features/pos/` uses the
authenticated catalog and Orders APIs. The browser supplies order composition
(menu-item IDs, quantities, and order type), while the server remains
authoritative for availability, pricing, taxes, totals, persistence, and
authorization.

## Context and capabilities

POS waits for `ApplicationContextService` to finish loading the canonical
organization, workspace, restaurant, outlet, and capability state. Catalog
access requires `menu-items.READ`; order submission requires `orders.CREATE`.
Both checks use the selected outlet scope when an outlet is selected, otherwise
the selected restaurant scope. These client checks control the experience only:
the API independently validates identity, tenant hierarchy, outlet assignment,
and capability on every request.

The authenticated interceptor adds the current canonical context headers.
`GET /api/v1/menu-items` is constrained to the selected restaurant and outlet.
The POS consumes the endpoint's complete paginated response rather than
assuming the first 100 menu items are the entire catalog. Server filtering
excludes items explicitly marked unavailable for the selected outlet.

Context changes clear the context-bound menu, cart, and displayed order, and
cancel an in-flight menu read or order HTTP request. A cancelled order request
can have an uncertain server outcome; the POS retains that attempt's original
context and idempotency key for explicit reconciliation, and does not replay it
under a different context.

## Order creation and retries

`POST /api/v1/orders` receives tenant context plus order type, item IDs,
quantities, and the existing `source: POS` field. It does not receive trusted
prices, discounts, taxes, or totals. The API calculates and returns the
canonical order. The POS retains the cart after a failed request and prevents
duplicate submissions while one is pending.

The POS sends the existing optional `Idempotency-Key` for a submission. A
retry uses the same key and exact captured context/payload; the backend replays
the original order for a matching payload and rejects a conflicting payload.
The POS verifies that a returned order matches the captured tenant context
before displaying it.

## Realtime and lifecycle

Orders exposes `ORDER_PLACED` and `ORDER_STATUS_CHANGED`; it does not expose an
order-created event. POS listens on the selected restaurant/outlet order
channel and refreshes its created order only for matching lifecycle events.
It also refreshes after realtime reconnect. The API response remains the
immediate source for the successful create result, so realtime is a
reconciliation/invalidation mechanism rather than a submission prerequisite.
Changing context, losing permission, or destroying the component unsubscribes
the selected order channel.

Unknown future order status strings remain displayable; the lifecycle UI
offers actions only for statuses with a known transition mapping.

## Acceptance evidence

Frontend tests cover capability/context readiness, failed and duplicate
submissions, context changes, idempotent reconciliation, response scope
checks, realtime filtering/reconnect refresh, pagination, cleanup, and outlet
scope for Orders lifecycle actions. The PostgreSQL HTTP acceptance suite
covers outlet availability, authoritative order pricing/persistence/audit,
idempotent replay/conflict, status history, outlet positive controls, audited
cross-outlet/restaurant/workspace authorization denials, and cross-tenant
isolation.

The production-optimized browser artifact was exercised against the local
authenticated API and isolated PostgreSQL fixtures with API mocks disabled.
The browser test switched from an authorized outlet to restaurant-wide scope
and confirmed the outlet-only features were denied, created an order and
verified the server total, then placed it in a second tab and observed the
live POS state refresh. Logout returned to sign-in, removed the refresh token,
and closed the realtime socket.

The local browser run used the `staging` runtime environment name with the
local HTTP API URL; the optimized production build itself was used. The
`production` runtime's HTTPS-only API validation was not exercised with a
trusted local certificate. Full regression results are recorded in
`PROMPT-053-POS-ORDERS-INTEGRATION-FINAL.md`.
