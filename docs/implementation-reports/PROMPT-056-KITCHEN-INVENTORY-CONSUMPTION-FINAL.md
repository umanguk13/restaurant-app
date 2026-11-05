# Prompt 056 — Kitchen → Inventory Consumption Integration

## Status

**PARTIAL**

The existing explicit Inventory stock-consumption command is documented and its outlet/restaurant boundary was strengthened and unit-tested. Automatic Order/KOT-to-Inventory consumption is not implemented: the repository has no workflow trigger, recipe/BOM or menu-to-inventory mapping, or authoritative Order/KOT source ownership check. Adding a deduction in Angular or deriving quantities would invent business behavior and violate this prompt's constraints.

## 1. Existing Inventory domain audited

Inspected Inventory routes, controllers, use cases, repositories, Sequelize models, migration 009, OpenAPI, capability catalog, audit catalog, realtime catalog, existing architecture documentation, tests, and the client Inventory pages/service. Also searched the Orders, Kitchen, and Catalog backend modules for inventory/consumption dependencies and recipe/BOM entities.

Existing entities are `InventoryCategory`, `InventoryUnit`, `InventoryItem`, `StockBalance`, `StockMovement`, and `InventoryIdempotencyKey`. Migration 009 defines no recipe/BOM or ingredient mapping tables.

## 2. Actual consumption trigger

Consumption is **not** triggered by order placement, KOT creation, KOT completion, or KOT-item completion. It is available only through the explicit `POST /api/v1/inventory/stock/consume` operation.

## 3. Actual Inventory contract

- **Entities:** inventory categories, units, items, outlet stock balances, stock movements, idempotency records.
- **Endpoints:** existing `/api/v1/inventory/stock/consume`, stock/balance reads, and movement reads. No duplicate endpoint was added.
- **Capability:** `inventory-stock.CONSUME`; the consume route requires outlet scope.
- **Scope:** inventory item master data belongs to a restaurant and may be restricted to one outlet. Stock balances and movements belong to an item/outlet pair.
- **Ledger:** `stock_movements`, with movement type `SALE_CONSUMPTION`, quantity, before/after balance, reference type/ID, idempotency key, and actor.
- **Balance:** stored `stock_balances` record; available quantity is maintained as on-hand less reserved quantity. The command reduces reserved quantity by up to the consumed quantity.
- **Context:** authorization resolves the protected inventory resource; the command accepts an outlet ID, now checked against the inventory item's restaurant and any item-specific outlet.

## 4. Implementation changes

- Added validation in the shared stock item/scope check so stock commands reject an outlet that does not belong to the inventory item's restaurant. This closes cross-restaurant balance/movement writes for restaurant-wide items; item-specific outlet restrictions remain enforced.
- Added unit coverage for successful explicit consumption, audit/movement contents, same-key replay, insufficient stock with no partial success writes, and cross-restaurant outlet rejection.
- Added [kitchen-inventory-consumption.md](./docs/architecture/kitchen-inventory-consumption.md) and updated [inventory.md](./docs/architecture/inventory.md) with the current contract and limitations.
- No client-side stock mutation, Order/KOT hook, recipe mapping, or new API was added.

## 5. Order/KOT → Inventory flow

No automatic flow exists. Order and Kitchen use cases have no Inventory dependency. The explicit consume request accepts caller-provided item, outlet, quantity, and generic reference values; it does not look up an Order or KOT. Connecting lifecycle completion to this command would require deciding the trigger and the item/quantity mapping, neither of which the current contract defines.

## 6. Recipe/BOM mapping

**NOT SUPPORTED.** There are no recipe/BOM, ingredient, or menu-item-to-inventory-item entities or mappings. Ingredient quantities cannot be derived from Order/KOT contents.

## 7. Stock/ledger behavior

The explicit command runs balance update, movement creation, and audit in a Sequelize transaction. It records a `SALE_CONSUMPTION` movement with before/after on-hand balances. Requested quantity must be positive. If requested quantity exceeds on-hand stock, the current use case throws `BUSINESS_RULE_VIOLATION` (HTTP 400) before balance update, movement creation, or successful consumption audit. No PostgreSQL runtime measurement was performed in this task.

## 8. Idempotency

`Idempotency-Key` is accepted by the existing controller. The use case hashes the request payload; a same-key/same-payload replay returns the saved result, and a same-key/different-payload request returns `RESOURCE_CONFLICT` (HTTP 409). The focused unit test verified a sequential same-key replay results in one balance update, movement, and success audit. Concurrent same-key PostgreSQL behavior was not tested.

## 9. Concurrency

The balance repository requests a row update lock when loading an existing balance inside the command transaction. Concurrent PostgreSQL consumption was not exercised; no concurrency acceptance claim is made.

## 10. Insufficient stock

The observed use-case contract returns `BUSINESS_RULE_VIOLATION`/HTTP 400 when on-hand stock is less than requested. A focused unit test verifies no balance update, movement, or success audit occurs. Low-stock and insufficient-stock behavior was not verified against PostgreSQL.

## 11. Transaction consistency

The use case passes the same Sequelize transaction to idempotency, balance, movement, and audit operations. This is the implementation contract; PostgreSQL commit/rollback behavior was not runtime-tested here.

## 12. Authorization

- **Outlet:** consume requires `inventory-stock.CONSUME` with outlet scope and uses the inventory item as the authorization target. Outlet-specific items reject a different outlet. The use case now also verifies the selected outlet belongs to the item's restaurant.
- **Restaurant:** inventory items and stock operations are tied to the restaurant; a restaurant-wide item can be used at its restaurant's outlets according to the existing parent-scope capability model.
- **Workspace / organization:** the authorization service resolves the requested resource scope through the tenant hierarchy. No runtime forged-context or cross-tenant Inventory test was run for this prompt.
- **Forged context:** no new trust in client context was introduced. HTTP authorization and the use-case outlet/restaurant validation remain authoritative. Runtime header-forgery behavior was not tested here.

## 13. Audit

The explicit operation records `STOCK_CONSUMED` with the movement as resource, outlet scope, authenticated actor, and metadata containing reference type, reference ID, and quantity. The audit write participates in the same transaction. Unit coverage verified the success audit call; database audit persistence was not runtime-verified.

## 14. Realtime

**NOT SUPPORTED for consumption.** The catalog defines `INVENTORY_LOW_STOCK` and `INVENTORY_OUT_OF_STOCK`; no stock-consumed event producer was found. API refresh is required to observe movement changes.

## 15. PostgreSQL runtime evidence

- **Database name:** Not run; no fresh Prompt 056 PostgreSQL database was created.
- **Migration result / fixture:** Not run.
- **Runtime test count:** 0. No Inventory PostgreSQL runtime suite exists in the repository, and this work did not create one.
- **Before/after stock, ledger, source Order/KOT, duplicate check:** Not measured in PostgreSQL.
- **Unit evidence:** 5 Inventory use-case tests passed, including successful ledger/audit construction, sequential idempotent replay, insufficient-stock no-mutation behavior, and foreign-restaurant outlet rejection.

This does not establish runtime database correctness or an Order/KOT-linked consumption.

## 16. Browser acceptance

Not run. No API-backed Inventory consumption UI exists, and there is no authoritative mapping or source validation with which a browser could safely trigger Order/KOT consumption. No mock or client-side deduction was used. Consequently, frontend/backend URLs, actor, outlet, order/KOT, movement result, context switch, and logout acceptance are not claimed.

## 17. Regression tests

| Command | Result |
| --- | --- |
| Focused Inventory use-case tests | Passed: 5/5 |
| `npm run server:test` | Passed: 74 suites, 213 tests; 20 suites and 121 tests skipped by existing gates |
| `npm test -- --watch=false` | Passed: 72/72 client tests |
| Inventory PostgreSQL runtime test | Not available / not run |

The default backend suite did not exercise PostgreSQL-gated runtime tests.

## 18. Builds

| Command | Result |
| --- | --- |
| `npm run server:build` | Passed |
| `npm run build:client` | Passed |
| `npm run build:client:pwa` | Passed |

## 19. Known warnings

The client builds report existing configured warnings: initial bundle 873.60 kB (500 kB budget), POS stylesheet 5.54 kB (5 kB budget), and online-ordering stylesheet 5.22 kB (5 kB budget). Budgets were not increased.

## 20. Contract limitations

- There is no Order/KOT consumption trigger.
- There is no recipe/BOM or menu-to-inventory mapping, so stock items and quantities cannot be derived.
- Generic movement reference fields are stored but are not foreign keys or validated against Order/KOT ownership. A caller can supply a string reference; the backend does not establish that it belongs to the actor, restaurant, or outlet.
- The existing client Inventory screens use demo/in-memory data and are not an API-backed acceptance surface. They were not represented as real inventory evidence.
- No inventory-consumed realtime event exists.
- PostgreSQL transaction, concurrency, tenant-matrix, and browser acceptance remain unverified.

## 21. Remaining blockers

Product/backend contract decisions are required before a safe vertical integration can be completed:

1. Define an authoritative consumption trigger and ownership-checked source linkage to an Order or KOT.
2. Define or provide an existing mapping from menu/order items to inventory items and quantities (or an explicit authorized operator workflow for selecting them).
3. Add fresh-PostgreSQL integration coverage for source ownership, tenant/outlet isolation, idempotency under concurrency, insufficient stock, and transaction/audit persistence.
4. Provide an API-backed Inventory browser surface and run the production browser acceptance against the supported flow.

No further domain behavior should be inferred in Prompt 056 to work around these blockers.

## 22. Prompt 057 readiness

**NOT READY.** Prompt 056 is **PARTIAL**, not COMPLETE. Do not proceed to Prompt 057 until the consumption trigger, source ownership, and inventory mapping contract are defined and the missing runtime/browser acceptance is completed.
