# Prompt 061-R — Final Inventory Consumption Runtime Closure

## 1. Status

**COMPLETE**

Prompt 061 order-driven inventory consumption and its PostgreSQL, authorization, production-PWA, and regression acceptance are complete. No Prompt 061 runtime blocker remains.

## 2. Scope and runtime corrections

Consumption remains part of the existing `READY -> COMPLETED` order transition. No lifecycle, costing, procurement, modifier, reversal, or new authorization capability was added.

PostgreSQL runtime testing exposed two production defects, both corrected with narrow changes:

- The order row lock had been applied to an eager-loaded association query, which PostgreSQL rejected during a real order transition. Completion now locks the base order row first, then loads its associations inside the same transaction.
- A restaurant-scoped movement-read grant allowed a forged outlet context on the consumption-history route. The route now requires the existing `inventory-movements.READ` permission at `OUTLET` scope and derives the outlet from authenticated request context.

The existing architecture note now states the exact outlet-level history authorization rule. See [inventory-order-consumption.md](./docs/architecture/inventory-order-consumption.md).

## 3. Runtime

| Item | Value |
|---|---|
| Database | `restaurant_061r_runtime_20261008_final` |
| PostgreSQL | 18.6, isolated loopback cluster on port 55439 |
| Migrations | 31 applied; 0 pending |
| Backend | Compiled `dist/server/server.js`, connected to the disposable database |
| Frontend | Production PWA artifact in `dist/client/browser`, served locally on port 4200 |
| API | Local compiled backend on port 3000 |
| API mocks | Disabled (`false`); browser requests reached the real API |
| PWA worker | Registered and controlling the browser page |

The runtime database, its disposable cluster, and both local application servers were removed/stopped after evidence capture. Unrelated temporary data was preserved.

## 4. PostgreSQL acceptance

The final acceptance database was created empty, then all 31 current migrations were applied and migration status verified before exercising the application.

### Successful finalization

The production-PWA browser completed the runtime's `READY` order `R061-9`:

- Order ID: `ad9a1f4d-a5dd-4c4d-ab4d-18c7026b75ef`
- Final status: `COMPLETED`
- Consumption header ID: `bf1ac01c-0ce3-485e-be1e-fe250700572f`
- Outlet ID: `dbd40ac4-dc8d-4eb3-86a6-6b89c8581d3c`
- Actor ID on the consumption, movements, and audit: `60777776-3a65-4b2f-aec5-eb70243ed8ff`
- Recipe snapshot: Burger v2; three immutable component lines

Direct PostgreSQL comparison for that browser-completed order:

| Component | Recipe source | Waste-adjusted quantity | Consumed quantity |
|---|---:|---:|---:|
| Patty | 140 g | 308 g | 0.308 kg |
| Cheese | 50 g | 100 g for sold quantity 2 | 0.100 kg |
| Bun | 1 piece | 2 pieces for sold quantity 2 | 2 pieces |

The order has exactly three `SALE_CONSUMPTION` movements. Each movement has `reference_type = ORDER`, the same order ID as `reference_id`, an item-specific order idempotency key, and the authenticated actor ID:

| Movement ID | Quantity |
|---|---:|
| `0490cb34-7be7-4d56-86d8-f82b23c0a8c7` | 0.308 kg |
| `3a0b40ee-387c-4d29-8cc5-1b202e4699bf` | 0.100 kg |
| `dd02e9ae-eccc-4be3-87a1-425ae61eb4c1` | 2 pieces |

The associated `STOCK_CONSUMED_FOR_ORDER` audit row is `SUCCESS`, has `actor_type = USER`, the same actor/outlet/restaurant, references the consumption header, and records the order ID and item count 3.

### Other transaction and calculation scenarios

The dedicated Prompt 061 PostgreSQL suite passed all seven tests, verifying:

- Existing order finalization creates stock changes, immutable recipe snapshots, movements, audit, and readable history atomically.
- Recipe waste and g-to-kg conversions; the v1 Patty calculation for two burgers was `150 g × 2 × 1.10 = 330 g = 0.330 kg`.
- Aggregation across order items. A Burger plus Pizza uses one aggregated Cheese stock movement of `0.180 kg`; the history retains the recipe-line snapshots.
- Missing-recipe failure, insufficient stock, and insufficient available stock when quantities are reserved leave the order `READY` and create no consumption, movement, or success audit.
- Injected movement-persistence failure rolls back prior balance mutation; after removing the injected trigger, a normal retry succeeds.
- Concurrent completions against 0.500 kg Patty produce exactly one `COMPLETED` order and one unchanged `READY` order, one consumption, and the expected single balance decrement.
- Recipe v1 history remains unchanged and archived after v2 is activated and used.
- Repeating completion returns the existing lifecycle's HTTP 400 invalid-transition response; it creates no duplicate consumption, movement, or audit.

The final database contained 6 consumption headers, 20 immutable consumption lines, and 19 sale-consumption movements. The injected-failure test's `finally` cleanup dropped its trigger and function; a direct database query found 0 matching Prompt 061 injection triggers before cleanup.

## 5. Browser and PWA acceptance

Using the compiled backend and built production PWA, with API mocks disabled:

1. Signed in as the scoped runtime operator and selected Outlet A1.
2. Completed existing `READY` order `R061-9` through the Orders UI. The UI changed its status to `COMPLETED`.
3. Opened Inventory → Sale consumption and saw the same order ID, Burger v2 snapshot, and three consumed components confirmed directly in PostgreSQL.
4. Switched from Outlet A1 to Outlet A2. The A1 order was not displayed there; the page stated no completed orders had consumed inventory at A2.
5. Switched back to A1 and confirmed the same order and recipe snapshot were present.
6. Signed out; the browser returned to `/login`.

The production PWA service worker was active. API mocks were explicitly observed as `false`; Inventory stock, Orders, and consumption-history content came from the local PostgreSQL-backed API.

The browser operator received only disposable test-data read roles needed to render the SPA's existing dashboard and Inventory surfaces. Runtime authorization assertions were run using separate test identities before that UI-only fixture setup.

## 6. Authorization and API safety

The PostgreSQL runtime suite verified:

- Outlet A1 history contains its consumption records; the separate A2 and foreign-tenant histories return no A1 records.
- A restricted user receives HTTP 403; an unauthenticated request receives HTTP 401.
- A cross-outlet order read is rejected (HTTP 403/404).
- A forged outlet context is rejected (HTTP 400/403); it cannot expand authenticated scope.
- `PUT`, `PATCH`, and `DELETE` on consumption history are not exposed (HTTP 404/405).

The endpoint uses only the pre-existing `inventory-movements.READ` permission. No authorization capability or API contract was added during runtime closure.

## 7. Regression results

| Command or suite | Result |
|---|---|
| `npm run server:build` | PASS |
| `npm run build:client` | PASS |
| `npm run build:client:pwa` | PASS |
| Focused order, recipe, and OpenAPI unit tests | 4 suites passed; 15 tests passed |
| Prompt 061 PostgreSQL runtime | 1 suite passed; 7 tests passed |
| Existing recipe PostgreSQL runtime | 1 suite passed; 8 tests passed |
| Full backend Jest suite (`npm run server:test`) | 77 suites passed; 23 suites skipped; 237 tests passed; 156 tests skipped |
| Full Angular suite (`npm test -- --watch=false`) | 112 tests passed; 0 failed |

The full backend run retains 23 runtime/environment-gated suites (156 tests) as skipped; these are not counted as passes. The Prompt 061 consumption and recipe PostgreSQL runtime suites were then explicitly enabled and passed against the disposable PostgreSQL database.

Both client build commands completed without errors. They reported the existing configured budget warnings: the initial bundle was 937.05 kB against a 500 kB warning budget, and the online-ordering, POS, and Inventory component styles exceeded the 5 kB warning budgets.

## 8. Final acceptance matrix

| Acceptance | Result |
|---|---|
| Fresh disposable PostgreSQL database | PASS |
| 31 migrations applied; zero pending | PASS |
| Successful finalization and exact DB persistence | PASS |
| Recipe conversion and waste calculations | PASS |
| Aggregated sale movements | PASS |
| Missing recipe, insufficient stock, and reserved stock rollback | PASS |
| Injected movement write failure rolls back; normal retry succeeds | PASS |
| Concurrent completion is serialized without duplicate writes | PASS |
| Immutable v1 history survives v2 activation | PASS |
| Repeated finalization creates no duplicate writes | PASS |
| Outlet/tenant authorization, restricted user, and forged context | PASS |
| Read-only consumption history API | PASS |
| Mock-free production PWA order completion and history display | PASS |
| PWA context switching and logout | PASS |
| Backend/client/PWA builds and focused/full regression tests | PASS |
| Disposable runtime cleanup | PASS |

## 9. Remaining blockers

**NONE.**

## 10. Cleanup

- Stopped the compiled backend and local PWA static server.
- Dropped only the three Prompt 061 disposable databases created for this runtime closure.
- Stopped the isolated PostgreSQL 18.6 cluster and removed its named temporary directory.
- Verified port 55439 was no longer listening.
- Preserved unrelated `.tmp` entries, including `postgres-036c` and `notifications-038a-jest.json`.

Prompt 061 order-driven inventory consumption and its runtime acceptance closure are **COMPLETE**.
