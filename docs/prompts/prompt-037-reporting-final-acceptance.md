# Prompt 037 - Reporting Final Acceptance

## Status

PARTIAL

## PostgreSQL

- PostgreSQL: 18.6
- Host: `localhost`
- Port: `55432`
- Database: `restaurant_reporting_037`
- Node: `v24.19.0`
- npm: `11.5.2`
- `sequelize.sync()`: not used
- Final migration state: 14 migrations applied

Migration up, down, and re-up passed.

## Implemented Entities

Created `server/src/modules/reporting/` with:

- `ReportDefinition`
- `ReportExecution`
- `AnalyticsMetric`

The migration adds `report_definitions`, `report_executions`, and `analytics_metrics` with tenant, restaurant, status, code, execution, and date indexes.

## Implemented Report Catalog

Controlled server-side catalog:

- `SALES_SUMMARY`
- `ORDER_SUMMARY`
- `PAYMENT_SUMMARY`
- `INVENTORY_SUMMARY`
- `PROCUREMENT_SUMMARY`
- `CUSTOMER_SUMMARY`
- `LOYALTY_SUMMARY`

Reports read existing Orders, Payments, Inventory, Procurement, Customers, and Loyalty source tables. Client SQL/query definitions are rejected.

Sales uses `COMPLETED` Orders only; DRAFT and CANCELLED Orders are excluded. Date ranges are inclusive calendar dates implemented as a half-open timestamp interval ending after `dateTo`.

## Implemented KPI Catalog

Seeded controlled metrics include:

`TOTAL_SALES`, `NET_SALES`, `TOTAL_ORDERS`, `COMPLETED_ORDERS`, `CANCELLED_ORDERS`, `AVERAGE_ORDER_VALUE`, `TOTAL_DISCOUNTS`, `TOTAL_TAX`, `CAPTURED_PAYMENTS`, `REFUNDED_PAYMENTS`, `ACTIVE_CUSTOMERS`, `NEW_CUSTOMERS`, `LOW_STOCK_ITEMS`, `OPEN_PURCHASE_ORDERS`, `POINTS_EARNED`, and `POINTS_REDEEMED`.

The KPI endpoint reuses controlled report calculations for sales, orders, and payments.

## API Endpoint List

- `GET/POST /api/v1/reporting/definitions`
- `GET/PATCH/DELETE /api/v1/reporting/definitions/:id`
- `POST /api/v1/reporting/definitions/:id/execute`
- `GET /api/v1/reporting/executions`
- `GET /api/v1/reporting/executions/:id`
- `GET /api/v1/reporting/metrics`
- `GET /api/v1/reporting/metrics/:code`
- `GET /api/v1/reporting/kpis`

All routes use existing authentication, authorization, tenant context, normalized errors, request IDs, and centralized audit.

## Authorization Matrix

Reporting capabilities were added using the existing scoped permission model:

- `reporting-reports`: READ, CREATE, UPDATE, DELETE, EXECUTE
- `reporting-definitions`: READ, CREATE, UPDATE, DELETE
- `reporting-metrics`: READ, CREATE, UPDATE, DELETE

The runtime fixture verified an authorized user, missing SQL/query rejection, and authenticated restaurant scope. A full two-tenant missing-capability/wrong-capability HTTP matrix remains outstanding.

## Tenant/Scope Matrix

Report definitions and executions are restaurant-owned. Optional outlet filters are applied within the authenticated restaurant. Client body/header scope values do not replace the authenticated context.

The focused runtime fixture verified restaurant/outlet-filtered Order and Inventory source queries. A complete second-tenant cross-resource runtime matrix was not executed for Prompt 037.

## Report Correctness Results

Against real PostgreSQL, the reporting runtime suite verified:

- Sales gross sales: `100`
- Discounts: `10`
- Taxes: `9`
- Net sales: `99`
- Completed Order count and Order Summary
- Payment summary using a captured Payment source row
- Inventory summary using a StockBalance source row
- Procurement summary query execution
- Customer summary and Order association
- Loyalty earned/current balance summary
- KPI output
- Execution history
- Same-day date boundary `2026-01-01`
- SQL payload rejection

## Date/Time Boundary Results

`dateFrom` and `dateTo` require `YYYY-MM-DD`, reject reversed ranges, and use inclusive date semantics with an exclusive next-day upper bound. The same-day `2026-01-01` runtime fixture returned the expected completed Order values.

Restaurant timezone configuration is preserved as the intended business-time source; the first reporting foundation uses database timestamp comparisons and documents UTC/database-time fallback where conversion is not available.

## Failure/Rollback Results

Report execution records transition through RUNNING to COMPLETED. Exceptions update the execution to FAILED with an error code and clear result metadata. Reports only read source domains and do not mutate financial, inventory, customer, procurement, payment, or Loyalty state.

A dedicated forced-failure PostgreSQL runtime scenario was not added; failure-state handling is implemented but remains a remaining verification item.

## Audit Verification

Definition creation/update/deactivation and execution create centralized REPORTING audit records with actor and restaurant scope. Audit metadata excludes credentials and client SQL. Full action-by-action persisted audit assertions across two tenants were not completed.

## OpenAPI Verification

Dedicated reporting OpenAPI parity test: 1 suite, 1 test passed. All implemented reporting route families are represented with authentication and normalized error responses.

## PostgreSQL Runtime Evidence

- Fresh database: `restaurant_reporting_037`
- Migration up/down/re-up: passed
- Reporting PostgreSQL runtime: 1 suite, 2 tests passed
- Seven controlled reports executed successfully
- Execution history and KPI endpoint verified

## Test Counts

- Reporting PostgreSQL runtime: 1 suite, 2 tests passed
- Reporting OpenAPI parity: 1 suite, 1 test passed
- Full backend regression: 50 suites passed, 9 skipped; 150 tests passed, 47 skipped, 197 total

The skipped suites are existing runtime suites gated by their own environment flags. The required reporting runtime suite was explicitly enabled and passed.

## Full Regression Results

Full backend Jest regression passed with the counts above. Existing previously accepted domain tests remained green.

## Backend Build/Typecheck

- Backend typecheck: passed
- Backend build: passed

## Client Build

Passed with existing Angular bundle-size warnings.

## Defects Found/Fixed

- Corrected reporting source date filters to use the existing Orders/Payments quoted `createdAt` schema columns.
- Added the reporting `EXECUTE` permission action to the shared access vocabulary.
- Rejected arbitrary SQL/query payloads at the API boundary.

## Remaining Limitations

Prompt 037 remains partial because the following strict acceptance evidence was not completed:

- complete two-tenant PostgreSQL security matrix for wrong organization/workspace/restaurant/outlet and missing/unrelated capabilities
- dedicated failure-injection runtime proof for FAILED execution persistence
- exhaustive action-by-action audit assertions across every reporting mutation and tenant
- full deterministic Procurement result fixture with received/outstanding line-item values
- full date/timezone boundary coverage across configured non-UTC restaurant timezones
- dedicated report-definition lifecycle and cross-tenant runtime matrix

## Final Assessment

PARTIAL

The Reporting foundation, controlled catalog, APIs, migration, source-domain calculations, OpenAPI, and focused PostgreSQL runtime are implemented and passing. The strict Prompt 037 gate is not complete until the remaining security, audit, failure-injection, timezone, and exhaustive cross-domain fixture evidence is executed.
