# Prompt 053 — POS and Orders Integration Final

**Status: COMPLETE**

The existing Angular POS is integrated with the authenticated catalog and
Orders APIs. The backend remains authoritative for outlet availability,
authorization, pricing, totals, persistence, and order lifecycle.

## Changes delivered

- POS waits until canonical application context and capabilities are ready,
  then checks `menu-items.READ` and `orders.CREATE` at the selected outlet
  scope (or restaurant scope when no outlet is selected).
- The existing `GET /api/v1/menu-items` route excludes items explicitly
  unavailable at the selected outlet. POS loads every response page instead
  of silently truncating the catalog at 100 items.
- `POST /api/v1/orders` receives composition inputs only. The backend returns
  the canonical order and calculated totals; client prices and totals are not
  trusted or submitted.
- Submissions use the existing idempotency key. Failed and uncertain attempts
  retain their captured payload/context for safe reconciliation and are never
  replayed under a changed context.
- Orders lifecycle action capability checks now match the selected outlet or
  restaurant scope used by the backend. Unknown future statuses remain
  displayable without offering unsupported actions.
- Context changes clear context-bound POS state and cancel menu reads and
  active submissions. Order realtime subscriptions are outlet-specific,
  event-filtered, refreshed after reconnect, and cleaned up on context change
  or component destruction.

## Runtime and browser evidence

The gated PostgreSQL HTTP acceptance suite ran on a clean database with the
current migrations and passed **4 tests**. It verified:

- Outlet A1 menu listing excludes an explicitly unavailable product.
- Order creation rejects that unavailable item without persisting an order.
- An available item creates one order with backend-computed price/total,
  persisted item snapshot, `ORDER_CREATED` audit, and idempotent replay.
- Conflicting payload reuse of an idempotency key returns a conflict.
- Placing an order persists `DRAFT -> PLACED` status history and a successful
  `ORDER_PLACED` audit.
- Outlet A2 positive control succeeds for its authorized user.
- A1 attempts across outlet, restaurant, workspace, and organization scopes
  are denied; applicable outlet/capability denials are recorded as
  `AUTHORIZATION_DENIED`.
- Outlet-scoped listing and cross-outlet order-detail concealment behave as
  expected.

The production-optimized Angular build was served in a browser against the
real local API and the isolated PostgreSQL fixture with API mocks disabled.
The test:

1. Authenticated as the A1 outlet user and loaded the A1 menu; the unavailable
   item was absent.
2. Removed the selected outlet. The outlet-only menu and order-creation
   actions became unavailable. Restoring A1 restored the menu.
3. Created a draft order through the UI. The backend returned USD 12.50; the
   order, `ORDER_CREATED` audit, and `DRAFT` history row were present in
   PostgreSQL.
4. Placed the order through the authenticated Orders UI in a second tab.
   PostgreSQL recorded `ORDER_PLACED` and the `DRAFT -> PLACED` history row;
   the original POS view refreshed to `PLACED` through the live outlet
   realtime channel.
5. Signed out. The refresh token was removed and the realtime WebSocket
   closed.

The local run used the optimized production artifact with runtime
`environmentName: staging`, a local HTTP API URL, and `enableApiMocks: false`.
The artifact was built with the production configuration. The application's
`production` runtime HTTPS-only API URL validation was not exercised with a
trusted local certificate and is not represented as having been tested.

## Regression results

| Command | Result |
| --- | --- |
| Focused POS/Orders frontend tests | **14 passed** |
| `npm test -- --watch=false` | **51 passed** |
| Focused PostgreSQL POS/Orders acceptance | **4 passed** |
| `npm run server:test` | **74 suites passed, 20 skipped; 208 tests passed, 120 skipped** |
| `npm run server:build` | **Passed** |
| `npm run build:client` | **Passed** |
| `npm run build:client:pwa` | **Passed** |

The full backend runner skips its explicitly gated database runtime suites in
the default configuration; the POS/Orders PostgreSQL acceptance suite was
also run directly with its runtime flag enabled. Angular builds emit
configured bundle/style budget warnings; no budgets were raised or tests
disabled.

## Limitations and recommendation

- The API has no authoritative quote endpoint, so the POS displays no
  speculative client-side price total before submission.
- Orders does not define an order-created realtime event. The successful
  create response is displayed immediately; `ORDER_PLACED` and
  `ORDER_STATUS_CHANGED` are used for lifecycle refresh/reconciliation.
- Local browser acceptance used a staging runtime configuration because local
  HTTP does not satisfy the production runtime's HTTPS-only API requirement.
  The production-optimized artifact, real backend, PostgreSQL persistence,
  API mocks-off mode, and realtime lifecycle were exercised.

Prompt 053 is complete for the existing API contract. No new business
endpoint, authorization bypass, or synthetic realtime event was introduced.
