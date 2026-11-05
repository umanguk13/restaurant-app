# Prompt 058-R — Inventory Stock Operations Runtime Closure

**Status: PARTIAL**

## 01. Outcome and status

Closed the live Inventory API scoping defect and verified the optimized client against the compiled API and a fresh PostgreSQL database with API mocks disabled. The stock view, movement history, adjustment flows, outlet switching, audit persistence, and cleanup were exercised.

The full requested acceptance is not complete. The seeded A1 browser account is denied access to Procurement, so purchase-order and Goods Receipt browser scenarios could not run. Movement pagination beyond the first page and some cross-tenant browser scenarios also remain unverified. No unsupported completion claim is made.

## 02. Scope boundaries

This run stayed within the existing Inventory stock operations and Inventory–Procurement integration surfaces. It did not add unrelated domain behavior or change authorization policy to force the browser workflow.

## 03. Runtime setup

Used a newly created local PostgreSQL database, the compiled server, and the optimized Angular browser artifact. The backend used the test runtime configuration; the browser runtime configuration pointed to `http://localhost:3000/api/v1` and set `enableApiMocks:false`.

## 04. Fresh PostgreSQL database

Created `restaurant_058r_runtime_20261006_a13b` from `template0` on the local PostgreSQL instance. This was separate from the configured developer database.

## 05. Migration state

The migration runner verified **28 applied migrations and 0 pending**. A final direct PostgreSQL query also confirmed 28 rows in `schema_migrations`.

## 06. Deterministic tenant fixtures

Seeded Organization A with Workspace A, Restaurant A, and Outlets A1/A2, plus a separate Organization B hierarchy and Outlet B1. Seeded three A1 inventory items, one A2 item, one B1 item, and an active supplier for the required runtime fixture.

## 07. Browser identity and permissions

Authenticated as the seeded A1 operator and selected Organization A, Workspace A, Restaurant A, and Outlet A1. This account could access Inventory and the supplier navigation surface, but a direct visit to `/procurement?section=purchase-orders` was routed to `/forbidden` with “Your account cannot access this page.”

## 08. Compiled backend

The compiled backend build passed. The API was served on port 3000 and reported healthy/readiness state with PostgreSQL connected before acceptance.

## 09. Optimized Angular client

The standard client build and production/PWA build both passed. The optimized browser artifact was served locally on port 4300.

## 10. API mock state

Browser runtime configuration explicitly disabled API mocks. Inventory data and mutations observed in the browser came from the compiled API and PostgreSQL.

## 11. Authentication and context selection

Login, authenticated context loading, and selection of Workspace A / Restaurant A / Outlet A1 succeeded. After the backend restart invalidated the previous access token, the browser recovered through its authentication flow; refreshing Inventory then loaded live records.

## 12. Initial stock overview

The A1 stock overview loaded three items. Rice displayed 10 on hand, 0 reserved, and 10 available before browser adjustments; its average unit cost was 4.00. Milk and Oil also loaded with their seeded A1 balances.

## 13. Persisted stock balances and cost

After the UI adjustments, direct PostgreSQL assertions showed:

| Item | On hand | Reserved | Available | Average cost |
|---|---:|---:|---:|---:|
| Rice A1 | 11.000000 | 0.000000 | 11.000000 | 4.333333 |
| Milk A1 | 10.000000 | 0.000000 | 10.000000 | 2.000000 |
| Oil A1 | 10.000000 | 0.000000 | 10.000000 | 3.000000 |

## 14. Movement history workspace

The browser loaded the movement workspace from the API and showed the three seeded A1 opening movements before adjustments. Selecting Rice as the item filter and applying it returned only Rice movements.

## 15. Movement filters and pagination

The Item filter was exercised successfully. The UI showed “Page 1 of 1” with Previous and Next disabled for the small fixture. A second page was not exercised because the fixture did not contain enough records to cross the UI page-size boundary.

## 16. Movement detail and traceability

The browser movement detail panel showed type, quantity, before/after balance, unit and total cost, reason, reference, batch/lot, expiry, actor, outlet, timestamp, and notes for the inbound adjustment. The direct database query confirmed the same movement metadata and actor/outlet IDs.

## 17. Inbound adjustment

Recorded an A1 Rice adjustment of 2 units at unit cost 6 with reason, notes, batch, lot, and expiry metadata. The UI refreshed to 12 on hand and average cost 4.3333. PostgreSQL persisted an `ADJUSTMENT_IN` movement from 10 to 12 with total cost 12.

## 18. Outbound adjustment

Recorded an A1 Rice adjustment out of 1 unit. The UI refreshed to 11 on hand while average cost remained 4.3333. PostgreSQL persisted an `ADJUSTMENT_OUT` movement from 12 to 11.

## 19. Reserved-stock behavior

The Inventory PostgreSQL runtime suite passed its reserved-stock removal assertion: an adjustment that would consume reserved quantity is rejected. This behavior was not exercised through the browser because the UI does not expose reservation management.

## 20. Procurement purchase-order workflow

Not verified in the browser. The seeded A1 operator was denied access to the Procurement route, so this run did not create, submit, approve, or reject a purchase order. No role or capability was changed to bypass the denial.

## 21. Goods Receipt posting and weighted costing

Not verified in this run. The Procurement page was inaccessible to the seeded operator, so no receipt was created or posted and no `PURCHASE_RECEIPT` movement was generated. The current database contained zero A1 purchase orders and zero A1 Goods Receipts at final inspection.

## 22. Receipt cancellation and post-consumption handling

Not verified in this run because Procurement access was unavailable. The previously documented Prompt 057-R receipt acceptance is historical evidence only and is not claimed as a repeat of this Prompt 058-R runtime.

## 23. Outlet and organization isolation

The browser switched from A1 to A2 and reloaded a distinct one-item stock list showing Rice-A2 at 10 on hand, 0 reserved, and 10 available; A1’s three-item list did not remain displayed.

The Inventory PostgreSQL runtime suite also passed its A1/A2 and B1 access checks, forged tenant-context checks, and foreign movement-detail check. A live-browser B1 context/access attempt was not completed.

## 24. Audit, idempotency, rollback, and concurrency evidence

Direct PostgreSQL inspection found three successful `STOCK_OPENING_CREATED` audit events and two successful `STOCK_ADJUSTED` audit events for A1. Rice’s opening and adjustment movements persisted the authenticated actor and A1 outlet.

The 17-test Inventory PostgreSQL runtime suite passed idempotency replay/conflict checks, rollback on movement insertion failure, concurrent consumption serialization, reserved-stock protection, transfer balance checks, forged collection filters, and foreign movement detail denial. These runtime tests complement—but do not replace—the missing browser receipt workflow.

## 25. Regression and build results

- `npm run server:test` — **74 suites passed / 95 total**, **219 tests passed / 357 total**; 21 suites and 138 tests were skipped by existing opt-in gates.
- Inventory PostgreSQL runtime suite — **17/17 passed** in the fresh-PostgreSQL runtime run.
- `npm test -- --watch=false` — **91/91 passed** in Chrome.
- `npm run server:build` — passed.
- `npm run build:client` — passed.
- `npm run build:client:pwa` — passed.

The Angular builds retain existing warnings: initial bundle 893.04 kB against the 500 kB budget; Inventory SCSS 5.62 kB, POS SCSS 5.54 kB, and online-ordering SCSS 5.22 kB against 5.00 kB limits.

## 26. Cleanup, warnings, and remaining work

The browser signed out and returned to `/login`. The static server was stopped; the specific compiled API process was stopped; and the disposable acceptance database was dropped and verified absent.

The browser console also recorded WebSocket 503 handshake errors because realtime was disabled for this runtime. Inventory/API operations remained usable; realtime acceptance was not part of the verified result.

**Remaining to reach COMPLETE:** repeat with an authorized Procurement browser account; verify purchase-order lifecycle, two receipt posts, weighted costing, Goods Receipt traceability and cancellation/rejection behavior; exercise a multi-page movement result; and finish live-browser cross-tenant/capability checks required by the supplied checklist.

## Related implementation and tests

- [Inventory routes](server/src/modules/inventory/presentation/routes.ts)
- [Inventory PostgreSQL runtime tests](server/tests/integration/inventory.postgres.runtime.test.ts)
- [Inventory operations architecture](docs/architecture/inventory-stock-operations.md)
- [Inventory architecture](docs/architecture/inventory.md)
