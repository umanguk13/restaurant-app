# Inventory and Procurement Workspace Audit

## Scope and method

This audit inspects the active Angular routes and components, API clients, backend routes and validators, OpenAPI paths, Sequelize use cases/repositories, PostgreSQL runtime tests, and the Prompt 056–060 acceptance reports. Legacy components are distinguished from components actually mounted by `client/src/app/app.routes.ts`.

Classifications:

- `API_BACKED_COMPLETE`: the active workflow uses an existing API and has no material gap against this prompt.
- `API_BACKED_WITH_GAP`: the active workflow uses an API but misses a supported operation, complete collection coverage, or required operator state.
- `DEMO_BACKED`: the relevant active UI relies on in-memory/demo data.
- `CONTRACT_LIMITED`: the active product/API contract does not support the requested behavior; no unsupported behavior should be invented.
- `NOT_IMPLEMENTED`: no active workflow or suitable supported API exists.

## Workflow classification

| Domain/workflow | Classification | Evidence inspected | Verified gap or boundary |
|---|---|---|---|
| Inventory stock balance overview/detail | `API_BACKED_COMPLETE` | `inventory.component.ts`, `inventory.service.ts`, inventory routes and stock runtime tests; Prompt 067-R2 | Stock rows are server-paged, the canonical stock-by-item detail resource is loaded, and context changes clear old data. Prompt 067-R2 reconciled 125 item rows across seven pages and confirmed canonical stock detail. |
| Inventory item/category/unit loading and administration | `API_BACKED_COMPLETE` | `inventory.service.ts`, inventory-item-management component/API, inventory routes/OpenAPI; Prompt 104 and 067-R2 | The active workspace supports paged stock/item lists; Prompt 104 adds paged/searchable item management and loads all active category/unit option pages. Inventory item creation/editing does not overwrite on-hand stock. |
| Stock adjustment | `API_BACKED_COMPLETE` | `inventory.component.ts/html`, `inventory.service.ts`, `inventory.postgres.runtime.test.ts` | In/out controls use API idempotency keys and refresh authoritative balances; runtime coverage includes reserved-stock protection, costing, movements, and audit. |
| Stock transfer | `API_BACKED_COMPLETE` | Inventory template/component/service; `POST /inventory/stock/transfers`; `inventory.postgres.runtime.test.ts` | The active UI now uses the existing idempotent transfer endpoint, offers only another outlet in the selected restaurant, validates quantity, and refreshes authoritative balances. |
| Explicit stock consumption | `API_BACKED_COMPLETE` | `inventory.component.ts/html`, `inventory.service.ts`, `inventory.postgres.runtime.test.ts` | Manual-only API operation with outlet validation, backend authorization, idempotency, and authoritative refresh. It does not add a second order-consumption path. |
| Movement history, filters, paging, ordering | `API_BACKED_COMPLETE` | Inventory movement client/template; route/OpenAPI; inventory runtime tests and Prompt 058-R4 acceptance report | The UI uses server pagination (100 per page), retains filters for Previous/Next, sends supported filters, and requests newest-first ordering. Backend orders by timestamp and stable ID; Prompt 058-R4 recorded exact multi-page ID reconciliation. |
| Movement details and receipt traceability | `API_BACKED_COMPLETE` | Inventory template/client; movement detail route; Prompt 067-R2 | Selecting a movement fetches canonical detail and exposes receipt traceability; Prompt 067-R2 exercised canonical detail GETs for original and posted-receipt movements. |
| Stock alerts and reorder configuration | `API_BACKED_COMPLETE` | Replenishment component/service/spec; routes/OpenAPI; inventory runtime tests; Prompt 059 report | Backend computes availability, LOW/NORMAL status, suggestion, stable ordering, and paging. Client persists outlet config and only hands item/quantity/outlet to Procurement; it creates no PO. |
| Recipes/BOM and theoretical preview | `API_BACKED_COMPLETE` | Recipe component/service/spec; recipe routes/OpenAPI/runtime tests; Prompt 060 report | Draft/version lifecycle and preview use backend contracts; preview is theoretical and does not mutate stock. |
| Order-driven consumption and reversal history | `API_BACKED_COMPLETE` | Inventory component/service; `inventory-order-consumption.postgres.runtime.test.ts`; Prompts 061-R and 063 reports | Backend-authoritative completion/void services persist immutable original and reversal evidence; no reconstruction from current recipes or client stock deduction. |
| Inventory loading, empty, error, forbidden and context changes | `API_BACKED_COMPLETE` | Inventory and replenishment components/services/specs | Active outlet data is cleared on context changes; stale list requests are discarded and API errors are surfaced. |
| Supplier list and detail | `API_BACKED_COMPLETE` | Active Procurement route/component/API service; supplier backend routes/OpenAPI; Prompt 067-R2 | The UI uses server paging/search/status filters, canonical detail, and exposes the supported supplier editor fields. Prompt 067-R2 exercised supplier updates and canonical reload. |
| Supplier create/update | `API_BACKED_COMPLETE` | Procurement backend routes, validators, OpenAPI; active Procurement API service/template; Prompt 057-R and 067-R2 | Create/update use existing restaurant-scoped authorization and audit; the editor exposes supported supplier fields. Supplier deletion is not in the API contract. |
| Purchase-order list/filter/detail | `API_BACKED_COMPLETE` | Active Procurement component/API/template; procurement routes/OpenAPI | List search and status filtering are server-backed and paged; detail fetch is supported. Search validation is bounded at 120 characters. |
| Purchase-order create and submit/approve | `API_BACKED_COMPLETE` | Procurement component/API/spec; backend use cases/routes/OpenAPI; Prompt 057-R and Prompt 058-R4 reports | Existing backend calculates totals and enforces lifecycle transitions. UI creates a single line and exposes DRAFT → SUBMITTED → APPROVED; no frontend total authority is used. |
| Purchase-order edit/reject/cancel | `API_BACKED_COMPLETE` | Backend PATCH/reject/cancel routes, validators and use cases; active Procurement UI/API service; Prompt 067-R2 | DRAFT editing covers header and lines; Save Draft waits for scoped authorization, prevents duplicate submission, and reloads canonical detail. Reject/cancel preserve existing reasons and state rules. |
| Goods-receipt list/detail/create/post/cancel | `API_BACKED_COMPLETE` | Procurement component/API/template/spec; backend receipt routes/use cases; Prompts 057-R, 058-R4, and 067-R2 | Receipt creation records one outstanding PO line per receipt and supports partial plus subsequent receipts. Posting updates stock and PO state atomically; lists are paged; detail/post/cancel and cancellation availability checks use existing contracts. |
| Receipt posting, stock movements, weighted cost, concurrency, rollback | `API_BACKED_COMPLETE` | Procurement/inventory use cases/repositories; `reporting.timezone.postgres.runtime.test.ts`; Prompt 057-R and 058-R4 reports | Existing transaction and row locks protect receipt and PO lines; runtime evidence covers weighted averages, atomic rollback, concurrent post, idempotent replay, audit, movements, and cancellation stock-availability rejection. |
| Procurement-to-Inventory handoff | `API_BACKED_WITH_GAP` | Replenishment component/spec and Procurement component/spec; Prompt 059, 057-R, and 067-R2 reports | Handoff pre-fills the selected item, quantity, and outlet without auto-creating a PO. The Procurement item selector still loads only its first 100 active items; further pages are not yet exposed in that selector. |
| Procurement context/error/tenant behavior | `API_BACKED_COMPLETE` | Procurement component/spec/API; procurement backend tenant resolvers/routes; Prompt 057-R and 058-R4 reports | Outlet-scoped collections clear when context changes; restaurant-scoped supplier reads remain distinct. Backend overwrites or rejects forged tenant scope and resolves resources through persisted ownership. |
| Legacy supplier and procurement components | `DEMO_BACKED` (unmounted) | `app.routes.ts`, `suppliers.component.ts`, `procurement.component.ts`, `procurement.service.ts` | They still contain in-memory data, but current routes mount `ProcurementCrudComponent`; supplier URLs redirect to its API-backed section. They are not the active application surface and must not be used as evidence that the routed workflow is API-backed. |

## Implementation follow-up

The follow-up implementation reused the existing APIs and retained the first-outstanding-PO-line receipt contract. It added the supported stock-transfer form, supplier detail/create/update flows, server-backed pagination and filters for suppliers, purchase orders, and receipts, bounded supplier/PO search validation, stable tie-breaking for procurement result ordering, database pagination for receipt queries, and PO draft header edit plus reject/cancel actions. Inventory and Procurement routes are lazy-loaded so the optimized PWA build remains within its configured error budget.

Remaining verified limitations are the Inventory overview's first-page cap (100 rows), the unused stock-by-item/movement-detail endpoints, supplier form fields omitted from the full API schema, and draft PO line/other-header editing. The production-browser acceptance journey was not executed in this follow-up; fresh-database HTTP runtime coverage and the PWA build are recorded separately in the implementation report.

Capability scopes remain unchanged: Inventory transfer is `inventory-stock.TRANSFER` at restaurant scope; stock adjustment and explicit consumption are outlet-scoped; reorder settings are outlet-scoped; supplier operations are restaurant-scoped; PO list/create/submit/update and receipt operations are outlet-scoped, while PO approval/rejection/cancellation follow their existing restaurant-scope routes.

## Prompt 067-R pre-implementation re-audit

These classifications were recorded from the current source and API contracts before Prompt 067-R source changes:

| Previously reported gap | Classification | Current evidence |
|---|---|---|
| Inventory item/category/unit/stock collections stop at 100 | `REQUIRES_IMPLEMENTATION` | The active `InventoryService.load()` requests page 1 at page size 100 for all four endpoints. Inventory controllers, Joi schemas, and repositories already support page/pageSize and return pagination metadata (maximum page size 100). |
| Stock-by-item detail is not loaded | `REQUIRES_IMPLEMENTATION` | `GET /inventory/stock/:inventoryItemId?outletId=...` is mounted with `inventory-stock.READ` at restaurant scope and returns the selected outlet's canonical persisted balance. `InventoryComponent` currently presents the list-row snapshot instead. |
| Stock movement detail is not loaded | `REQUIRES_IMPLEMENTATION` | `GET /inventory/movements/:id` is mounted with `inventory-movements.READ`; the controller masks foreign restaurant/outlet movements as 404. The active UI currently selects a movement from list data without fetching this detail route. |
| Supplier optional fields are missing from the editor | `REQUIRES_IMPLEMENTATION` | Create/update Joi schemas support alternate phone, address lines, postal code, country, tax identifier, payment terms, credit limit, notes, and status in addition to currently exposed fields. Supplier API types already model these fields. |
| Draft PO line editing is missing | `REQUIRES_IMPLEMENTATION` | PATCH `/procurement/purchase-orders/:id` is outlet-scoped and its schema accepts `items`. The use case permits updates only in DRAFT, validates item/unit ownership and values, rebuilds lines, and recalculates canonical totals transactionally. |
| Authenticated production-browser end-to-end acceptance is absent | `REQUIRES_IMPLEMENTATION` | Prompt 067's report records only a sign-in page smoke. The existing API contract supports operator-initiated PO/receipt and stock workflows; runtime identities and disposable database acceptance must be established for this run. |

Inventory item, category, unit, stock, and movement endpoints use paged response envelopes. The stock-by-item endpoint is a single-outlet balance detail, while a restaurant-wide item request returns a paged balance collection. No new database schema or duplicate endpoint is required by this re-audit.

## Prompt 067-R post-implementation closure — 2026-10-14

The classifications above are preserved as the pre-implementation record. The implementation and acceptance status below supersede them for Prompt 067-R.

| Gap from the pre-implementation review | Post-implementation status | Evidence and remaining limit |
|---|---|---|
| Inventory collections were capped at the first 100 rows | `RESOLVED` | Inventory now uses server-backed paging, search, and category filtering. PostgreSQL runtime coverage verifies results beyond 100 rows and outlet isolation; the production-artifact browser displayed 125 items over 7 pages. |
| Canonical stock and movement details were not loaded | `RESOLVED` | Detail requests are wired into the Inventory workspace with loading/error handling. The browser journey loaded canonical stock detail; movement detail is covered by implementation and focused client tests, but was not separately exercised in the browser journey. |
| Supplier optional fields were missing from the editor | `RESOLVED` | Supplier create/edit now exposes the supported optional fields. Authenticated production-artifact browser checks created and edited a supplier and observed refreshed canonical details. Numeric credit-limit values are serialized safely and covered by a regression test. |
| Draft PO line editing was missing | `IMPLEMENTED; UI ACCEPTANCE PARTIAL` | The DRAFT editor supports header and line changes, with focused client tests; an authenticated API PATCH also succeeded and its canonical result appeared in the UI. The editor's Save Draft action did not issue a PATCH consistently in the browser run, so end-to-end UI save acceptance remains open. |
| Authenticated production-browser acceptance was absent | `PARTIAL` | Inventory, supplier create/edit, PO creation, and canonical PO read were exercised against the production PWA artifact and a real local API with mocks disabled. The complete acceptance journey, including a successful DRAFT editor save and later receipt/outlet-security workflows, was not completed. |

Prompt 067-R validation results and the exact acceptance boundary are recorded in the [Prompt 067-R closure report](../implementation-reports/PROMPT-067-R-INVENTORY-PROCUREMENT-CLOSURE-FINAL.md). Overall status remains **PARTIAL**; no Prompt 068 work was started.

## Prompt 104 follow-up

Prompt 104 adds the active API-backed inventory item manager and server-paged recipe list/detail using existing contracts. It also validates same-restaurant ownership on item outlet reassignment. These changes do not replace the existing stock, procurement, receipt, or recipe-consumption domains.

| Workflow | Prompt 104 result | Evidence and remaining boundary |
|---|---|---|
| Inventory item administration | `IMPLEMENTED; API/BROWSER ACCEPTANCE NOT RUN` | The active Inventory workspace now exposes an API-backed item manager with paged/searchable/status/category-filtered lists, canonical details, create/edit, status and outlet assignment. Category and unit option lists load every server page. The editor does not submit on-hand quantities. |
| Outlet assignment integrity | `IMPLEMENTED; UNIT TESTED` | Item updates validate a supplied outlet against the item's restaurant before persistence. Same-restaurant reassignment is accepted; a foreign-restaurant outlet is rejected without updating or auditing. The existing update transaction and audit event are retained. |
| Recipe list and detail | `IMPLEMENTED; API/BROWSER ACCEPTANCE NOT RUN` | Recipe listing now uses server paging, search, and status filters; selecting a recipe fetches and displays canonical detail and components. Existing authoring and theoretical preview behavior remain API-backed; preview does not mutate stock. |
| Broader inventory/procurement acceptance | `OPEN` | PostgreSQL, authenticated-browser, and manual acceptance were not run for Prompt 104. Historical Prompt 067-R2 acceptance is separate evidence. |

Focused evidence: 3 backend unit/OpenAPI suites (16 tests), 6 Inventory Angular specs (36 tests), server TypeScript build, and production client build passed. The client build succeeded with configured bundle/style budget warnings. No migration or database operation was run. See the [Prompt 104 final report](../implementation-reports/PROMPT-104-INVENTORY-PROCUREMENT-RECIPES-FINAL.md).

## Prompt 104-R follow-up

The pre-implementation matrix is preserved in the [Prompt 104-R final report](../implementation-reports/PROMPT-104-R-INVENTORY-PROCUREMENT-COMPLETION-FINAL.md). It distinguished existing operational features from the functional gaps addressed here; Prompt 104-R reused the existing stock ledger, Procurement receipt posting, recipe/version, order-completion consumption, and completed-order void reversal implementations.

| Workflow/gap | Prompt 104-R result | Evidence and remaining boundary |
|---|---|---|
| Restaurant-scoped stock balance filtering | `RESOLVED; UNIT TESTED` | Stock balance listing applies restaurant, category, and optional item filters through a required inventory-item join in the paginated balance/count query. This prevents a restaurant-scope list without an outlet from returning other restaurants' balances without materializing an unbounded item-ID list in application memory. A repository unit test verifies the join and scope predicates. |
| Receipt quantity reconciliation | `RESOLVED; UNIT TESTED` | Goods-receipt creation now requires `acceptedQuantity + rejectedQuantity === receivedQuantity` using the existing scaled-decimal helpers. Under- and over-accounted receipts are rejected before receipt, PO, stock, or audit writes. |
| Supplier purchase-order history | `IMPLEMENTED; UNIT TESTED` | The active supplier detail panel now loads and pages the existing supplier purchase-order history API, with loading, empty, and error states and stale supplier/context response protection. No duplicate backend endpoint was introduced. |
| Partial/multiple receipt posting | `REUSED` | Existing contracts permit partial accepted quantities and subsequent receipts against remaining PO quantities. Only posting accepted quantities updates the stock ledger and PO received totals; each receipt remains transactionally idempotent and auditable. Prompt 057-R/067-R2 provide historical disposable-PostgreSQL and browser evidence. |
| Recipe authoring/versioning, preview, consumption, reversal | `REUSED` | Existing outlet-scoped authoring/version history and theoretical preview remain; order `READY → COMPLETED` is the authoritative consumption event, and completed-order void uses persisted snapshots for full reversal. Refunds, customer returns, and partial reversals do not independently restore stock. See Prompts 060, 061-R, 062, and 063. |
| Remaining selector and lifecycle limits | `OPEN/CONTRACT-LIMITED` | The Procurement inventory-item selector still fetches only the first 100 active items. Receipt edit/delete, supplier delete, accounts-payable reconciliation, and partial stock reversals are not supported by current contracts and were not invented. |

Prompt 104-R focused evidence: 6 backend unit/OpenAPI suites (29 tests), 8 focused Inventory/Procurement Angular specs (56 tests), server TypeScript build, and production PWA build passed. The client build retains configured bundle/style budget warnings. No current PostgreSQL runtime, migration, authenticated-browser journey, or manual product acceptance was run. CORE-05 remains partial.
