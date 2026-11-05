# Prompt 104-R — Inventory, Procurement, and Stock Workflow Completion

## 1. Final status

**PARTIALLY_IMPLEMENTED**

Implementation and current validation details will be completed below. PostgreSQL runtime and authenticated-browser acceptance are intentionally deferred to consolidated P0 hardening; this report will not claim either from unit tests or historical evidence.

## 2. Initial repository state and preservation

- Branch: `main`.
- Revision: `c71413f7644e1110b88be69b92ea6415c8b63a53`.
- Staging area: empty.
- Initial worktree: 25 modified tracked paths and extensive untracked work, including Prompt 104 implementation, server/client feature work, documentation, and unrelated changes. All existing work is preserved.
- No reset, clean, stash, discard, stage, commit, or push was performed.

## 3. Prompt 104 implementation reused

Prompt 104's API-backed inventory item-management view, paging/search/status/category filters, canonical item detail, create/edit, outlet assignment, and recipe-list paging/detail behavior were inspected and retained. The restaurant-ownership validation for outlet reassignment is also retained. These workflows were not rebuilt.

## 4. Pre-implementation capability matrix

This matrix was produced before Prompt 104-R code changes from the current source, tests, route wiring, and historical reports. Historical PostgreSQL/browser results are provenance for prior bounded work only; they are not current Prompt 104-R acceptance.

| Capability | Baseline status | Existing implementation and evidence | Gap or boundary identified |
|---|---|---|---|
| Stock ledger and balance | Implemented, with a scope defect | `POST /inventory/stock/opening`, adjustments, transfers, consumption, paged movement list/detail, stock detail/list use `stock_balances` and immutable movements; transaction, idempotency, and audit paths exist (`server/src/modules/inventory/presentation/routes.ts:42-43`; `server/src/modules/inventory/application/use-cases.ts:48,52-77`). Prompt 067-R2 documents prior paging/detail browser evidence. | Restaurant-scoped `GET /inventory/stock` can return balances from other restaurants when no outlet is selected: router/controller inject restaurant scope, but `SequelizeStockBalanceRepository.list` ignores `restaurantId` (`server/src/modules/inventory/presentation/routes.ts:26-33,42`; `server/src/modules/inventory/infrastructure/repositories.ts:35`). |
| Stock adjustment and transfer | Implemented | Adjustment and transfer use transactions, idempotency, audit, positive-quantity and available-stock checks, and same-restaurant outlet validation (`server/src/modules/inventory/application/use-cases.ts:53-54`; `server/src/modules/inventory/presentation/routes.ts:42`). | No separate general stock-issue contract; explicit manual consumption and order-driven issue are the supported paths. Do not invent another ledger command. |
| Stock units and negative stock | Contract-limited | Existing stock commands use the inventory item's quantity/unit and decimal ledger values; reserved stock is protected. Recipe conversion validates unit compatibility and precision. | Stock mutation APIs do not perform unit conversion/precision enforcement beyond request and decimal checks. Negative available stock is rejected by existing operations; no new policy is needed. |
| Suppliers | Implemented | Restaurant-scoped list/detail/create/update and validation/status are wired in the Procurement workspace (`server/src/modules/procurement/presentation/routes.ts:40-47`; `client/src/app/features/procurement/procurement-api.service.ts:120-158`). | No supplier deletion or accounts-payable/invoice reconciliation contract exists; not inferred. |
| Purchase orders | Implemented | Draft create/edit (including lines), submit, approve, reject, cancel, list/detail, monetary totals, audit, idempotency, and legal state transitions exist (`server/src/modules/procurement/presentation/routes.ts:49-55`; `server/src/modules/procurement/application/use-cases.ts:14-31,224-250,287-293`; Prompt 067-R2). | Server-side supplier PO-history endpoint is not exposed as a dedicated active client view. |
| Partial/subsequent receiving | Implemented | Multiple receipts can consume remaining ordered quantity; accepted quantities advance PO received totals/status, with over-receiving rejected (`server/src/modules/procurement/application/use-cases.ts:72-80,295-330,315`). The active UI can create later receipts for outstanding quantities (`client/src/app/features/procurement/procurement-crud.component.ts:691-731`). | Existing contract creates a receipt for the first outstanding PO line; no broader receipt-edit/delete contract is present. |
| Receipt posting and stock reconciliation | Implemented | Posting updates stock balance/cost, creates a linked `PURCHASE_RECEIPT` movement, advances PO state, and records idempotency/audit within one transaction (`server/src/modules/procurement/application/use-cases.ts:102-153,330`; architecture note `docs/architecture/inventory-procurement-integration.md`). Prompt 057-R/067-R2 record historical PostgreSQL/browser reconciliation. | Receipt validator/application path allowed `acceptedQuantity + rejectedQuantity < receivedQuantity`; only accepted quantity affects stock and PO receipt totals (`server/src/modules/procurement/presentation/validators.ts:28`; `server/src/modules/procurement/application/use-cases.ts:312-316,328-336`). |
| Recipe authoring/versioning | Implemented | Outlet-scoped draft/create/edit/activate/archive, menu-item association, ingredient/unit validation, audit, and immutable versions exist (`server/src/modules/inventory/application/recipes.ts:250-306,308-459`; migration 030). Active Inventory → Recipes workspace provides authoring and detail. | No separate recipe route is needed; outlet/menu applicability follows the existing catalog model. |
| Theoretical preview | Implemented | Preview applies yield/waste/conversion and explicitly reports no stock mutation (`server/src/modules/inventory/application/recipes.ts:35-76,452-455`; `server/src/modules/inventory/domain/recipes.ts:79-92`). | Must remain theoretical; no gap identified. |
| Order-driven consumption | Implemented | Consumption is attached transactionally to the authoritative `READY → COMPLETED` order transition; it calculates and aggregates recipe ingredients, snapshots version data, updates balances/movements, and uses unique order/idempotency constraints (`server/src/modules/orders/application/use-cases.ts:365-389`; `server/src/modules/inventory/application/consume-completed-order.ts:43-168`; migration 031). | Orders without an effective active recipe or sufficient available stock cannot complete; this is the existing business rule. |
| Duplicate prevention and reversal | Implemented within supported lifecycle | Unique consumption records and idempotent stock commands prevent duplicate consumption; completed-order void reverses from the persisted snapshot transactionally (`server/src/modules/inventory/application/consume-completed-order.ts:34-40`; `server/src/modules/inventory/application/reverse-order-consumption.ts:54-176`; Prompt 063). | Full void reversal only. Refunds, customer returns, and partial reversals do not independently restore stock. |
| Angular operational workflows | Implemented with identified omissions | Inventory, item manager, movements, supplier/PO/receipt workspace, and recipe authoring are API-backed and context-aware. Prompt 067-R2 historically verified >100 inventory rows, canonical stock/movement detail, draft save, receipt posting, balance refresh, and context isolation. | Procurement's inventory-item selector remains capped at its first 100 rows; supplier PO history has no client view. No new runtime/browser acceptance is claimed here. |

## 5. Implemented functionality

- Fixed restaurant leakage in the stock-balance collection. A required inventory-item join constrains balances by the authenticated restaurant (and optional category/item filters) inside the paginated/count query, without materializing an unbounded item-ID list in application memory.
- Enforced receipt arithmetic reconciliation: accepted plus rejected quantity must equal received quantity using the existing decimal arithmetic helper. Mismatches fail before receipt, purchase-order, stock, movement, or audit writes.
- Added API-backed, paginated purchase-order history to the selected supplier detail, using the existing server endpoint. The UI shows PO number, status, date, and total, plus loading/empty/error and pagination states.
- Added regression coverage for restaurant/category stock filtering and under-/over-accounted receipt quantities.
- Preserved the Prompt 104 inventory item manager and recipe list/detail screens without rebuilding them.

## 6. Existing functionality reused

The existing stock ledger and balance model remain authoritative. Opening balance, adjustment, transfer, manual consumption, order-driven consumption, movement detail/history, and stock-by-item detail already use the inventory repositories and existing authorization/audit/idempotency paths. A posted goods receipt remains the supported Procurement-to-stock receipt operation.

Supplier CRUD, purchase-order draft/create/edit/submit/approve/reject/cancel, partial and subsequent receipts, receipt posting/cancellation, weighted-average cost, and immutable stock movements were already implemented. Posting remains the only point when an accepted receipt quantity enters on-hand stock; it updates receipt, PO received totals/status, balances, movements, idempotency, and audit in the existing Sequelize transaction.

Recipe draft authoring/editing, activation/archive/versioning, ingredient unit validation, theoretical preview, order `READY → COMPLETED` consumption snapshots, duplicate prevention, and full reversal for supported completed-order voids were already implemented. Preview remains theoretical. Refunds, customer returns, and partial consumption reversal do not independently restore stock.

## 7. Files changed

**Backend**

- `server/src/modules/inventory/infrastructure/models.ts` — define the stock-balance to inventory-item association for SQL-level scoped listing.
- `server/src/modules/inventory/infrastructure/repositories.ts` — apply restaurant/category/item filters through the joined inventory-item row before pagination.
- `server/tests/unit/inventory.repositories.test.ts` — regression for joined pre-pagination tenant/category filtering.
- `server/src/modules/procurement/application/use-cases.ts` — require accepted plus rejected receipt quantities to equal received quantity.
- `server/tests/unit/procurement.use-cases.test.ts` — under/over-accounted receipt regressions and assertions that rejected requests write nothing.

**Angular**

- `client/src/app/features/procurement/procurement-api.service.ts` — API client for the existing paginated supplier purchase-order-history endpoint.
- `client/src/app/features/procurement/procurement-crud.component.ts` and `.html` — supplier detail history list, paging, loading/empty/error states, and stale-response guards.
- `client/src/app/features/procurement/procurement-api.service.spec.ts` — verifies paginated history request/response.
- `client/src/app/features/procurement/procurement-crud.component.spec.ts` — flushes and verifies supplier history in the supplier-detail workflow.

**Documentation and tracking**

- `docs/architecture/inventory-procurement-workspace-audit.md` — corrected stale Prompt 067 gaps and recorded the Prompt 104-R capability outcomes.
- `docs/architecture/inventory-procurement-integration.md` — records receipt quantity reconciliation.
- `docs/restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md` — updated CORE-05 evidence and remaining runtime/browser gate.
- `docs/ai-workflow/BATCH-TRACKER.md` — recorded standalone Prompt 104-R as report-ready; acceptance remains pending.
- This final report.

## 8. Database and migration changes

No schema or migration change was required. The safeguards use existing query, decimal arithmetic, and transaction contracts. No database connection, migration, fixture, cleanup, or rollback was run; PostgreSQL/browser acceptance is deferred to consolidated P0 hardening as permitted by the prompt.

## 9. API endpoints

No backend route or OpenAPI contract was added. Existing operations reused include:

- `GET /inventory/stock` — the existing restaurant/outlet/capability-scoped stock list now applies the resolved restaurant through a required inventory-item join before balance pagination.
- Existing stock opening, adjustment, transfer, consumption, stock-detail, movement list, and movement-detail routes.
- Existing supplier, purchase-order, and goods-receipt routes.
- `GET /procurement/suppliers/:supplierId/purchase-orders` — existing paged endpoint is now called by the active supplier-detail panel.
- Existing outlet-scoped recipe list/detail/create/update/activate/archive/preview endpoints and the order completion/void flows.

Receipt arithmetic equality is enforced in the application use case, in addition to the request's existing field-level schema validation. No API payload shape changed.

## 10. Angular screens

The active `/inventory` workspace continues to mount Prompt 104 item management, stock balance/detail, adjustment, transfer, movement history/detail, replenishment, and Recipes. The active `/procurement` workspace continues to mount suppliers, purchase orders, and goods receipts. Supplier detail now displays server-backed purchase-order history with paging and explicit loading, empty, and error states. The existing items selector still loads only the first 100 active inventory items; this is a documented remaining UI limitation.

## 11. Stock ledger and balance rules

No second ledger or client-side stock authority was introduced. Opening, adjustment, transfer, consumption, and receipt-posting operations continue writing stock movements and balances within their existing transactions. Procurement receipt posting alone adds accepted receipt quantities to stock; `receivedQuantity` and `rejectedQuantity` are reconciliation data, and rejected quantities do not increase stock.

Stock list scoping now constrains balances through a required inventory-item join before count/pagination, optionally further constrained by category and item. This keeps tenant filtering in the database query without materializing every matching item ID in application memory. Existing outlet filters remain applied to balances. Existing mutation rules protect reserved/available stock and reject negative available-stock outcomes. Stock quantity inputs continue to use the inventory item's configured unit; no new conversion or negative-stock policy was invented.

## 12. Purchase-order and receiving lifecycle

Existing PO state transitions, server-calculated money/totals, and audit/idempotency behavior remain unchanged. Partial receipts and later receipts against the outstanding PO quantity are supported. A receipt is created for the first outstanding PO line under the current UI contract. Posting is the inventory boundary and is transactionally atomic with PO received quantities/status, stock balance/cost, purchase-receipt movements, idempotency, and audit.

Receipt creation now rejects both under-accounting and over-accounting where accepted plus rejected differs from received. Existing over-receive prevention remains authoritative. No unsupported receipt edit/delete or invoice/accounts-payable reconciliation workflow was added.

## 13. Recipe and consumption behavior

Existing versioned outlet-scoped recipe authoring and component/unit validation remain. Preview is theoretical and cannot mutate stock. Consumption occurs only at the existing `READY → COMPLETED` order transition, uses the effective recipe and persists immutable recipe/component/unit snapshots plus stock movements. Duplicate consumption is prevented by existing uniqueness/idempotency controls.

Full reversal is supported only through the existing completed-order void operation and uses the persisted consumption snapshot. Payment refunds, generic customer returns, and partial item/quantity reversals do not automatically restore stock.

## 14. Authorization and tenant-isolation controls

No capability policy was weakened. Existing restaurant-scoped stock reads and outlet-scoped stock mutations retain their route middleware. The stock repository now applies the restaurant filter before pagination, closing the case where a restaurant-level stock list without an outlet could include another restaurant's balances. Supplier/PO/receipt and recipe operations retain their existing restaurant/outlet capability and ownership resolvers. The supplier-history UI reuses the existing authorized API and ignores stale responses when supplier or tenant context changes.

## 15. Exact tests and results

Commands ran in `D:\Project\restaurant-app`:

| Evidence type | Command | Result |
|---|---|---|
| Backend unit/OpenAPI tests | `npm run server:test -- --runTestsByPath server/tests/unit/inventory.repositories.test.ts server/tests/unit/inventory.use-cases.test.ts server/tests/unit/procurement.use-cases.test.ts server/tests/unit/openapi.inventory.test.ts server/tests/unit/openapi.inventory-recipes.test.ts server/tests/unit/openapi.procurement.test.ts` | Exit 0; 6 suites, 29 tests passed. |
| Focused Angular tests | `npm test -- --watch=false --browsers=ChromeHeadless --include=client/src/app/features/inventory/inventory-item-management.component.spec.ts --include=client/src/app/features/inventory/inventory-item-management-api.service.spec.ts --include=client/src/app/features/inventory/inventory.component.spec.ts --include=client/src/app/features/inventory/inventory.service.spec.ts --include=client/src/app/features/inventory/inventory-replenishment.component.spec.ts --include=client/src/app/features/inventory/inventory-recipes.component.spec.ts --include=client/src/app/features/procurement/procurement-crud.component.spec.ts --include=client/src/app/features/procurement/procurement-api.service.spec.ts` | Final run exit 0; Chrome Headless 156; 56/56 passed. An initial supplier-history component run failed because the test matcher omitted query parameters; the matcher was corrected, and the final run passed. |
| Server TypeScript build | `npm run server:build` | Exit 0. |
| Angular production/PWA build | `npm run build:client:pwa` | Exit 0; output generated at `dist/client`. Existing budget warnings remain: initial chunk 919.10 kB vs 500 kB; style warnings for POS (5.27 kB), online ordering (5.22 kB), inventory (5.62 kB), and orders (5.07 kB), each against 5 kB. |
| PostgreSQL / migration runtime | Not run | Explicitly deferred by this prompt; no disposable target was independently verified or used. |
| Authenticated browser acceptance | Not run | Explicitly deferred to consolidated P0 hardening. |
| Manual operator acceptance | Not run | No manual product acceptance was performed. |

These are focused unit/OpenAPI and Angular component/service tests plus build/type-check evidence. No current HTTP/PostgreSQL runtime acceptance is claimed.

## 16. PostgreSQL/browser acceptance

**NOT_RUN for Prompt 104-R.** The prompt permits deferring both to consolidated P0 hardening. Historical evidence includes Prompt 057-R's disposable PostgreSQL/browser workflow, Prompt 058-R4's acceptance matrix, Prompt 067-R2's authenticated PWA/real-PostgreSQL Save Draft, receipt, stock-detail, movement-detail and isolation checks, Prompt 060's recipe authoring/preview evidence, Prompt 061-R's order completion consumption, and Prompt 063's void reversal. These reports are historical and were not rerun in this invocation.

## 17. Known limitations

- Procurement's inventory-item selector still requests only the first 100 active items; subsequent selector pages/search are not exposed.
- Receipt creation follows the existing first-outstanding-PO-line contract; receipts cannot be edited/deleted through the current API.
- Supplier deletion, invoice/accounts-payable matching, and dedicated stock-reconciliation workflows are not supported by existing contracts.
- Stock issue remains the existing manual consumption command or order-driven consumption; no parallel generic issue endpoint was introduced.
- Only full completed-order-void consumption reversal is supported. Refunds, customer returns, and partial reversals remain outside the inventory reversal contract.
- PostgreSQL/browser/manual acceptance is deferred; CORE-05 therefore remains partial.

## 18. CORE-05 status and recommended next P0 module

**CORE-05: PARTIALLY_IMPLEMENTED.** The stock-list tenant filter, receipt quantity reconciliation, and supplier PO history gaps are fixed. Existing stock, procurement, recipe, and order-consumption workflows were reused. The first-100 PO item selector limitation remains, and Prompt 104-R PostgreSQL/browser acceptance is deferred, so completion criteria are not met.

Recommended next P0 module: **CORE-06 Shell and context navigation**, after separate authorization. Keep consolidated P0 PostgreSQL/browser hardening for CORE-05 and other deferred modules distinct; no CORE-06 work was started here.

## 19. Stop and preservation

Prompt 104-R implementation and reporting are complete for this invocation. No Prompt 105, workforce, P2, or other module was started. No files were staged, committed, or pushed; the initial dirty and untracked work was preserved.
