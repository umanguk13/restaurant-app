# Prompt 067 — Inventory and Procurement Workspace

**Status: PARTIAL**

## Summary

Completed the verified API integration gaps in the active Inventory and Procurement workspaces without adding endpoints or changing database schema. The active Inventory page now exposes the existing outlet-to-outlet stock transfer operation. Procurement now supports supplier detail/create/update, server-backed paging and filtering for suppliers, purchase orders, and receipts, and supported draft purchase-order header editing, rejection, and cancellation. Supplier and purchase-order search queries are accepted with a 120-character bound, and procurement list queries use stable ordering and database paging.

The audit found additional gaps that remain open, and the required authenticated production-browser acceptance journey was not completed. The result is therefore **PARTIAL**, not a claim of full acceptance.

Detailed workflow classification and remaining limitations are recorded in [the Inventory and Procurement workspace audit](../architecture/inventory-procurement-workspace-audit.md).

## Changed behavior

- Wired Inventory transfers through the existing idempotent API. The form is shown only with the restaurant-scoped transfer capability and uses another outlet in the same restaurant as destination.
- Added supplier detail and create/update flows using restaurant-scoped capabilities. Supplier search and status filters are server-side and paged.
- Added server-backed search/status filters and paging for purchase orders and receipts.
- Added purchase-order draft header editing for supplier and expected delivery date, and exposed the existing restaurant-scoped reject/cancel actions with required reasons.
- Bounded supplier and purchase-order search validation, added stable ID tie-breakers to procurement ordering, and changed receipt paging to use a database query.
- Lazy-loaded the Inventory and Procurement routes so their feature code is not part of the initial application bundle.
- Updated a runtime test that assumed the database had exactly 29 migrations; the current schema has 33, so it now checks the baseline migration count without rejecting later migrations.

## Verification evidence

| Check | Result |
|---|---|
| Fresh PostgreSQL database | Created a uniquely named disposable database, applied all 33 migrations, and confirmed each migration was applied. |
| Inventory/Procurement PostgreSQL runtime | 5 suites passed, 51 tests passed: inventory stock, recipes, order consumption/reversal, Procurement/reporting runtime, and Procurement route tests. |
| Focused Angular Inventory/Procurement | 20 tests passed, including transfer, supplier create/update, and draft PO update coverage. |
| Full Angular suite | 138 tests passed. |
| Full backend Jest suite | 78 suites passed; 244 tests passed and 166 runtime-gated tests were skipped. |
| Backend TypeScript build | Passed. |
| Production PWA build | Passed. Initial bundle was 873.61 kB (below the 1 MB error threshold); Angular reports the configured 500 kB initial-bundle warning and existing component stylesheet budget warnings. Inventory and Procurement are emitted as lazy chunks. |
| Production artifact browser smoke | The final optimized artifact served successfully and rendered its `/login` view in Chrome. No API mocks were enabled. |
| Runtime cleanup | Stopped the temporary PWA servers and removed the exact disposable database and temporary owner role; absence was verified. |

## Remaining work / acceptance limits

- Inventory item, category, unit, and stock overview loading still requests only the first 100 rows; the active overview has no server-backed list paging.
- The UI does not fetch the existing stock-by-item or movement-detail resources. Movement history continues to show the summary fields returned in its list response.
- The supplier editor does not yet expose every optional field in the supplier API contract.
- Draft purchase-order editing is limited to supplier and expected delivery date; line items and other supported header fields are not editable.
- The browser check stopped at successful rendering of the optimized artifact's sign-in page. The authenticated stock → alert/handoff → PO submit/approve → receipt post → balance/cost/movement → outlet-switch/restricted-denial/logout journey was not executed.

No Prompt 068 work was started.
