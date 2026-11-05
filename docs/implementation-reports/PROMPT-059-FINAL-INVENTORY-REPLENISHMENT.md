# Prompt 059 Final Inventory Replenishment Acceptance

## 1. Status

**COMPLETE**

Prompt 059 outlet-scoped replenishment configuration, deterministic stock alerts, and operator-controlled Procurement handoff are implemented and accepted.

## 2. Objective and Scope

The feature uses existing Inventory items and outlet stock balances to configure reorder thresholds, calculate alerts and suggestions on the backend, and hand low-stock items to the existing purchase-order screen.

No forecasting, AI, automatic purchase-order submission, automatic stock deduction, or separate alert store was added.

## 3. Runtime

- Database: `restaurant_059_runtime_20261007_1430` (disposable PostgreSQL database)
- Backend: compiled `dist/server/server.js`, HTTP API on `127.0.0.1:3000`
- Frontend: production Angular/PWA artifact from `dist/client/browser`, served on `127.0.0.1:4300`
- Runtime configuration: local acceptance mode; Redis and realtime disabled
- API mocks: disabled (`enableApiMocks=false`)
- Readiness endpoint: ready; database connected
- Cleanup: both named disposable Prompt 059 databases were dropped after acceptance; each had zero active sessions.

## 4. Migration Status

- Applied migrations: **29**
- Pending migrations: **0**
- Migration 029 creates the outlet-scoped reorder configuration table, uniqueness and validation constraints, indexes, and required capabilities.

## 5. Data Authority and Integrity

Available stock is sourced from the existing Inventory `quantity_available` balance. No second stock ledger or frontend-calculated stock authority was introduced. A missing balance is treated as zero by the backend query.

The database enforces one reorder configuration per item and outlet. Reorder point must be non-negative; reorder quantity must be positive; optional maximum stock must be at least both values.

## 6. API Surface

The existing Inventory API surface now includes:

- `GET /inventory/reorder-config`
- `PUT /inventory/reorder-config`
- `GET /inventory/stock-alerts`

Inputs are validated, responses use the established `{ data, pagination }` envelope, and no stock mutation or Procurement submission endpoint was added.

## 7. Authorization

- `inventory-reorder.READ` governs outlet reorder settings and alert reads.
- `inventory-reorder.MANAGE` governs configuration writes only.
- Existing Inventory stock capabilities continue to govern stock operations.
- Missing/revoked access is denied by the backend independently of frontend controls.

Runtime coverage passed for permitted and denied users and scoped operations. No authorization policy was weakened.

## 8. Tenant Scope and Isolation

Restaurant and outlet scope comes from the authenticated request context. The new endpoints do not accept caller-supplied tenant identifiers in their query or body contracts. Item ownership and outlet association are checked before writes; list queries remain scoped to the authorized context.

Runtime tests exercised forged context, outlet boundaries, and authorization denial. In browser acceptance, changing from Outlet A1 to Outlet A2 cleared A1 alert data; the A2 user context had no reorder-read capability and received the expected unauthorized state rather than A1 data.

## 9. Deterministic Alert Rules

- `LOW`: available stock is less than or equal to the configured reorder point.
- `NORMAL`: available stock is greater than the configured reorder point.
- The default alert view shows LOW rows; NORMAL and ALL are supported filters.
- Ordering is stable: LOW first, then available stock ascending, item name, and item ID.

## 10. Recommendation Calculation

The backend supplies suggestions only for LOW alerts:

- With a maximum stock level: `max(0, maximum stock - available stock)`.
- Without a maximum: the configured reorder quantity.

The client renders this backend result and does not implement a parallel business rule.

## 11. Configuration Persistence and Audit

Configuration writes are transactional with `REORDER_CONFIG_CREATED` or `REORDER_CONFIG_UPDATED` audit records. Audit failure rolls back the configuration write; no success-shaped response is returned for failed writes. Alert reads are not audited.

## 12. Inventory UI

The Inventory workspace includes Stock Alerts and Replenishment Settings alongside existing stock and movement workspaces. Settings show available stock as read-only, support outlet-specific configuration, and expose search, status filters, pagination, refresh, and capability-aware controls.

Production browser acceptance verified settings save and persistence after a full reload.

## 13. Numeric Input Regression

Production browser acceptance exposed a defect where Angular number inputs emitted numeric values while the save handler called `.trim()` on strings. The three reorder inputs now normalize `string | number | null` values to strings before validation. A focused regression test covers numeric values and an empty optional maximum.

## 14. Filtering and Pagination

The APIs and UI retain the established pagination envelope and stable ordering. Focused PostgreSQL runtime coverage passed for paging and filter behavior. Browser acceptance exercised the LOW and NORMAL filters and confirmed the resulting alert state follows the backend values.

## 15. Procurement Handoff

For a LOW Rice alert in Outlet A1, the UI navigated to:

`/procurement/new?section=purchase-orders&inventoryItemId=e00a88ae-f0ec-462a-aff9-491b1c12ded3&quantity=21.000000&outletId=9d2e8844-3432-4dc2-9b9a-468167c9ae9d`

The inventory item, suggested quantity, and outlet were prefilled. Supplier and unit cost remained blank, the create button remained disabled, and the screen stated that no purchase order had been created. No order was submitted.

## 16. Browser Stock-State Acceptance

Using the production PWA and existing Inventory UI/API:

1. Rice in Outlet A1 began at available stock **4**, reorder point **10**, reorder quantity **20**; it displayed LOW with a suggested quantity of 20.
2. Saving reorder quantity **21** persisted after a full browser reload.
3. An attributed addition of 7 changed stock from **4 → 11**. With the reorder point still 10, Rice disappeared from LOW and appeared under NORMAL at 11.
4. The reorder point was temporarily set to 12 for the low-alert Procurement handoff check; the suggestion was 21.
5. An attributed removal of 7 restored stock from **11 → 4**.
6. The fixture configuration was restored to reorder point **10** and quantity **20**. Rice again displayed LOW at available stock 4 with suggestion 20.

## 17. Purchase-Order Creation Boundary

The handoff only navigates to the existing form. No supplier or price is inferred, the operator must complete those fields, and no purchase order is created automatically. The browser acceptance verified the empty purchase-order list and the disabled incomplete form before leaving the screen.

## 18. Regression Results

- Full backend suite (`INVENTORY_RUNTIME=1`): **255 passed**, **117 skipped**, across **78 passed suites** and **18 skipped suites**.
- Focused PostgreSQL runtime suite: **19/19 passed**.
- Full Angular suite: **101/101 passed**.
- Focused replenishment component suite: **3/3 passed**.
- Focused backend rule/OpenAPI suites: **13 passed**.
- Workspace diagnostics for the changed component, template, and spec: **no errors**.

Skipped tests are reported above and are not included in the pass counts.

## 19. Build Results

- `npm run server:build`: **PASS**
- `npm run build:client`: **PASS**
- `npm run build:client:pwa`: **PASS**

Both client builds completed with the existing bundle/style budget warnings documented in Section 20.

## 20. Warnings and Remaining Blockers

There are **no Prompt 059 blockers**.

Non-blocking observations:

- Client initial bundle: **915.09 kB** against a 500 kB budget. Three component style budgets were also exceeded: Inventory **5.62 kB**, POS **5.54 kB**, and online ordering **5.22 kB**, each against 5 kB.
- The disposable browser runtime had realtime disabled; the shell's unrelated websocket connection attempts therefore returned 503. Inventory and Procurement HTTP acceptance completed successfully.
- Backend tests reported 117 skipped tests in 18 skipped suites; the dedicated PostgreSQL runtime suite was separately run and all 19 tests passed.

## 21. Prompt 060 Readiness

**READY**

Prompt 059 Inventory Replenishment Configuration and Stock Alerts, including the Inventory/Procurement handoff acceptance, are COMPLETE. No automatic purchase-order creation, stock deduction, forecasting, or AI behavior was introduced.
