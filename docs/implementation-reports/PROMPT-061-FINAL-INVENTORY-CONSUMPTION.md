# Prompt 061 — Final Inventory Consumption

## 1. Status

**COMPLETE** — runtime closure is recorded in [PROMPT-061-R-FINAL.md](./PROMPT-061-R-FINAL.md).

The implementation, migrations, PostgreSQL transaction/authorization scenarios, production PWA flow, and regressions have now been verified against a fresh disposable PostgreSQL 18.6 database. The earlier runtime blocker is closed; exact evidence and skipped-test accounting are in the Prompt 061-R report.

## 2. Scope delivered

- Tied stock consumption to the existing `READY -> COMPLETED` order transition. The existing order status route and `orders.STATUS` authorization remain the only completion path.
- Added migration `031-create-inventory-consumptions` with immutable consumption headers and line snapshots.
- Added effective outlet recipe resolution at completion date and reused `RecipeConsumptionService` for recipe yield, conversion, and waste calculations.
- Aggregated consumption by inventory item; locked balances in deterministic item-ID order; checked available stock; and updated on-hand/available quantities, sale movements, consumption history, and audit records inside the order transition transaction.
- Rejected missing recipes, unsupported unit conversions, unlinked menu items, and insufficient available stock. Reserved stock is not consumed.
- Added an outlet-context-scoped, read-only consumption-history endpoint and Inventory view.
- Wired the consumption service in both the Orders controller and the online-ordering orders factory.
- No modifier consumption, cancellation/refund reversal, forecasting, or new authorization capability was added.

## 3. Runtime

Database: `restaurant_061r_runtime_20261008_final` on the isolated PostgreSQL 18.6 runtime; 31 migrations applied, 0 pending  
Backend: Compiled `dist/server/server.js`, connected to the isolated database  
Frontend: Production PWA artifact at `dist/client/browser`, served locally  
Mocks: Disabled; live API requests verified and the PWA service worker was active

## 4. Acceptance matrix

| Check | Result | Evidence |
|---|---|---|
| Existing finalization transition retained | PASS | Consumption is invoked only for the existing `READY -> COMPLETED` transition |
| Same transaction ordering | PASS | Focused use-case test verifies the consumption callback precedes order update |
| Stock aggregation and reserved-stock protection | PASS | PostgreSQL runtime verified aggregate movements and insufficient/reserved-stock rollback |
| Recipe/version snapshots | PASS | PostgreSQL runtime verified v1 remains immutable after v2 activation |
| Concurrent order / balance locking | PASS | Concurrent PostgreSQL finalization produced one completion and one unchanged READY order |
| Order rollback on consumption failure | PASS | Missing recipe, insufficient/reserved stock, and injected movement-persistence failure left no partial consumption writes |
| Read-only scoped consumption history API | PASS | Existing outlet-scoped `inventory-movements.READ`; forged outlet context rejected; write methods unavailable |
| Cross-tenant/outlet runtime isolation | PASS | A1, A2, and foreign-tenant history results verified; restricted and unauthenticated access denied |
| Migration 031 applies on fresh database | PASS | All 31 migrations applied; no pending migrations |
| Browser/PWA acceptance | PASS | Mock-free production PWA completed a READY order, displayed its history, switched outlets, and logged out |

## 5. Automated validation

- `npm run server:build` — PASS
- `npm run build:client` — PASS (bundle/style budget warnings only)
- `npm run build:client:pwa` — PASS (bundle/style budget warnings only)
- Focused order/recipe/OpenAPI unit tests — 4 suites, 15 tests passed
- Prompt 061 PostgreSQL runtime — 1 suite, 7 tests passed
- Existing recipe PostgreSQL runtime — 1 suite, 8 tests passed
- Full backend Jest suite — 77 passed, 23 skipped; 237 tests passed, 156 skipped
- Full Angular suite — 112 tests passed, 0 failed

The client builds report the configured initial bundle and component-style budget warnings; there are no build errors. Backend skips are reported separately from the two passing PostgreSQL runtime suites.

## 6. Remaining blocker

No remaining Prompt 061 blocker. Repeating completion follows the existing lifecycle and returns HTTP 400; PostgreSQL evidence confirms it creates no duplicate consumption, movement, or audit. See [PROMPT-061-R-FINAL.md](./PROMPT-061-R-FINAL.md) for detailed runtime records and final cleanup state.
