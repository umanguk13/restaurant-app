# Prompt 037C - Reporting Final Acceptance

## Status

COMPLETE (using the user-approved PostgreSQL port `5432` instead of the originally specified `55432`; the deviation is recorded below).

The original `55432` endpoint remained unavailable. Following the user's explicit direction to continue on the working `5432` instance, a fresh `restaurant_reporting_037c` database was created and all required acceptance checks were executed there. No 037/037A/037B database results are used as 037C evidence.

## PostgreSQL

- Version: PostgreSQL 18.6, x86_64-windows, 64-bit.
- Host: `localhost`
- Port used: `5432`
- Originally requested port: `55432`; both `::1:55432` and `127.0.0.1:55432` refused TCP connections. The available server accepted connections only on `5432` during this run.
- Database: `restaurant_reporting_037c` (confirmed absent before creation; created fresh for 037C).
- Connection: successful; authenticated runtime user `postgres`.
- Migration sequence: `up` passed; `down` passed; `up` passed. The acceptance database was reset through the registered migration runner before final full backend Jest, then all 14 registered migrations were confirmed applied.
- Schema verification: `report_definitions`, `report_executions`, and `analytics_metrics` exist. Nine Reporting indexes exist, including primary, unique, status, and execution-history indexes; the migration created the expected foreign-key, uniqueness, primary-key, and non-null constraints.
- `sequelize.sync()`: not used. Schema creation/rollback/reapplication used only registered migrations.
- `server:migrate:status`: all 14 registered migrations report `applied: true` after final runtime tests.

## Timezone Runtime

- Settings source: existing `outlet_settings.timezone`, `restaurant_settings.timezone`, and existing Restaurant timezone field. No new timezone configuration was added.
- Resolution: for an outlet-filtered report, the active outlet setting applies only after confirming the outlet belongs to the authenticated restaurant. Otherwise resolution falls back to active restaurant settings, Restaurant timezone, then UTC. Restaurant-level requests use restaurant settings/entity then UTC.
- Conversion: PostgreSQL `AT TIME ZONE` converts local midnight at `dateFrom` and midnight after `dateTo` into absolute timestamp boundaries. Stored source timestamps are unchanged.
- Runtime configuration: Tenant A Restaurant = `UTC`; Outlet A1 settings = `Asia/Kolkata`, proving outlet precedence. Tenant B has separate UTC restaurant and Pacific/Honolulu outlet settings.

For local date `2026-01-01`, the expected UTC interval was `[2025-12-31T18:30:00Z, 2026-01-01T18:30:00Z)`.

| Persisted Order | UTC timestamp | Expected Jan 1 | Actual Jan 1 | Result |
|---|---|---|---|---|
| A | `2025-12-31T18:29:59.999Z` | Exclude | Excluded | PASS |
| B | `2025-12-31T18:30:00.000Z` | Include | Included | PASS |
| C | `2025-12-31T18:30:00.001Z` | Include | Included | PASS |

| Query range | Expected boundary fixture count | Actual | Result |
|---|---:|---:|---|
| Same day `2026-01-01` at Outlet A1 | 2 | 2 | PASS |
| Previous day `2025-12-31` at Outlet A1 | 1 | 1 | PASS |
| Next day `2026-01-02` at Outlet A1 | 0 | 0 | PASS |
| Cross-day `2025-12-31` through `2026-01-01` at Outlet A1 | 3 | 3 | PASS |
| Same day `2026-01-01` using Restaurant UTC (no outlet filter) | 0 | 0 | PASS |
| Foreign outlet passed with Tenant A credentials | No Tenant B source rows | 0 rows; execution stayed Tenant A | PASS |
| Missing configured timezone fallback | UTC | Unit test verified UTC bind | PASS |

## Authentication Matrix

The matrix was sent over real Reporting HTTP routes for every protected route shape, with normalized body/request-ID and secret-leak assertions.

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Missing token | 401 `UNAUTHORIZED`, requestId and normalized error | 401 `UNAUTHORIZED`; no token/password/stack/DB credential in response | PASS |
| Malformed token | 401 normalized denial | 401 `UNAUTHORIZED`; normalized body | PASS |
| Invalid token | 401 `TOKEN_INVALID` | 401 `TOKEN_INVALID`; normalized body | PASS |
| Expired token | 401 `TOKEN_EXPIRED` | 401 `TOKEN_EXPIRED`; normalized body | PASS |
| Inactive user | Authentication/authorization denial | 403 `ACCOUNT_INACTIVE`; normalized body | PASS |

All cases asserted `requestId`, `error.code`, `error.message`, and `error.details`; response bodies did not contain JWT contents, password, database credentials, or stack traces.

## Authorization Matrix

All route families were tested over actual Reporting HTTP routes. Each protected route was exercised with authorized, missing-capability, unrelated-capability, and inactive users. The limited user had no Reporting capabilities; the unrelated user had only Orders read.

| Route family | Authorized | Missing capability | Unrelated capability | Inactive user |
|---|---|---|---|---|
| Definitions list/read | 200 | 403 `FORBIDDEN` | 403 `FORBIDDEN` | 403 `ACCOUNT_INACTIVE` |
| Definition create | 201 | 403, no row added | 403, no row added | 403 |
| Definition update | 200 | 403, no mutation | 403, no mutation | 403 |
| Definition deactivate/delete | 200 | 403, no mutation | 403, no mutation | 403 |
| Report execution | 201 | 403, no execution/source mutation | 403, no execution/source mutation | 403 |
| Execution history list/detail | 200 | 403 | 403 | 403 |
| Metrics list/detail | 200 | 403 | 403 | 403 |
| KPI read | 200 | 403 | 403 | 403 |

Denied mutation attempts left definitions, executions, and source rows unchanged. Persisted denial records included action `AUTHORIZATION_DENIED`, domain `AUTHORIZATION`, and status `DENIED`.

## Tenant Matrix

Tenant A and B each had independent organizations, workspaces, restaurants, outlets, users, definitions, and persisted completed Orders. Tenant B's authorized user executed its own SALES report and received exactly one Tenant B Order.

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Tenant A → Tenant A definitions/executions/source | Allowed | Authorized list/read/report requests succeeded | PASS |
| Tenant A → Tenant B definition/execution | Rejected | 404 for definition, execution detail, and execute path | PASS |
| Tenant B → Tenant A definition/execution | Rejected | 404 for definition and execution detail | PASS |
| Tenant B → Tenant B source/report | Allowed | Tenant B SALES result contained its one Order | PASS |
| Wrong organization header | Cannot widen/replace JWT scope | Request returned only Tenant A definitions | PASS |
| Wrong workspace header | Cannot widen/replace JWT scope | Request returned only Tenant A definitions | PASS |
| Wrong restaurant header | Rejected | 403 | PASS |
| Foreign outlet | Cannot select foreign timezone or return foreign data | 0 rows, execution remained in Tenant A | PASS |
| Body/query scope override | Cannot widen scope | Body/query extra scope fields rejected with 400 | PASS |
| Cross-tenant update/deactivate | Rejected | 404 for both directions | PASS |
| Cross-tenant execution history | Rejected/scoped | Detail 404; each history list contained only its own restaurant | PASS |

## Definition Lifecycle

| Operation/check | Expected | Actual | Result |
|---|---|---|---|
| Create controlled definition | 201 and persisted row | Created successfully before catalog list seeding | PASS |
| Read | Returns own definition | 200 | PASS |
| Update | Persists changed name/version | 200 with updated name | PASS |
| Deactivate/delete | Status becomes INACTIVE | 200; persisted | PASS |
| Duplicate code | Conflict, no duplicate | 409; count unchanged | PASS |
| Malformed/unknown definition | Controlled validation rejection | 400 | PASS |
| SQL, query, queryDefinition, queryType, custom reportType, unknown code | Rejected; no arbitrary SQL | 400 for every attempted input | PASS |
| Inactive definition execute | Rejected without execution row | 400; execution count unchanged | PASS |
| Cross-tenant update/delete/execute | Rejected | 404 in both tenant directions | PASS |
| Persisted lifecycle audit | CREATE, UPDATE, DELETE with correct actor/resource/scope/time/sanitization | All three asserted from PostgreSQL | PASS |

## Failure Injection

Runtime was explicitly run with `NODE_ENV=test`, `REPORTING_RUNTIME=1`, and `REPORTING_FORCE_EXECUTION_FAILURE=1`; the trigger remains test/runtime-gated.

| Check | Expected | Actual | Result |
|---|---|---|---|
| State updates | `PENDING → RUNNING → FAILED` | Persisted execution ended FAILED after the service's PENDING create and RUNNING/FAILED updates; unit test also asserts update order | PASS |
| Retained failure | Row remains with FAILED and `errorCode` | Persisted row found with `DATABASE_ERROR` | PASS |
| Result metadata | No false success/result | `rowCount=0`, `executionMetadata=null`, normalized 503 response | PASS |
| Failure audit | No successful execution audit | Zero successful REPORT_EXECUTION audit rows for failed execution | PASS |
| Source protection | All source rows unchanged | Full serialized source snapshots matched before/after | PASS |
| Recovery | Subsequent request completes | Same report returned 201/COMPLETED after flag disabled | PASS |

## Procurement Runtime

Supplier, PO, receipt, and receipt posting were created through existing authenticated Procurement HTTP/application paths and source-domain tables, not reporting result rows. Items were priced at 10 and 5 respectively; PO total was 200. The receipt accepted 6 of Item A and all 20 of Item B.

| Measure | Expected | Actual | Result |
|---|---:|---:|---|
| PO count | 1 | 1 | PASS |
| Ordered quantity | 30 | 30 | PASS |
| `orderedValue` (persisted PO total) | 200 | 200 | PASS |
| `orderedItemValue` (quantity × unit cost) | 200 | 200 | PASS |
| Received quantity | 26 | 26 | PASS |
| Received value | 160 | 160 | PASS |
| Outstanding quantity | 4 | 4 | PASS |
| Outstanding value | 40 | 40 | PASS |
| Correct supplier filter | Only fixture PO | 1 PO with expected totals | PASS |
| Unknown supplier / foreign outlet | No contributing PO | 0 totals | PASS |
| No double count / source mutation | One PO; source rows unchanged by report | Verified by full serialized before/after source snapshots | PASS |

During runtime verification, two existing Procurement defects were fixed: counter SQL now uses the migration's quoted camelCase timestamp columns, and oversized base64 idempotency request hashes are SHA-256 hashed to fit the existing 200-character column. Short legacy hash values are preserved for replay compatibility.

## Seven Reports

All values below were produced through Reporting HTTP requests on 037C from the current deterministic fixture. The base fixture's report date is `2026-01-01`; the separate Procurement source fixture is created and queried over its own inclusive date range.

| Report | Expected | Actual | Result |
|---|---|---|---|
| SALES_SUMMARY | Gross 100; discounts 10; tax 9; net 99; 1 completed order; average 99 | 100 / 10 / 9 / 99 / 1 / 99 | PASS |
| ORDER_SUMMARY | DINE_IN: total 1, completed 1, cancelled 0, average 99 | Exact expected values | PASS |
| PAYMENT_SUMMARY | CARD: 1 payment; captured 99; refunded 0; net collected 99 | Exact expected values | PASS |
| INVENTORY_SUMMARY | On hand 20; reserved 2; available 18; cost 2.5; value 45; not low stock | Exact expected values | PASS |
| PROCUREMENT_SUMMARY | 1 PO; ordered 30/value 200; received 26/value 160; outstanding 4/value 40 | Exact expected values and filters | PASS |
| CUSTOMER_SUMMARY | 1 total/active customer; 0 new; 1 customer order; sales 99 | Exact expected values | PASS |
| LOYALTY_SUMMARY | 1 account; 0 earned/redeemed/adjusted for Jan 1 fixture range; current balance 50 | Exact expected values | PASS |

All seven results carried the authenticated restaurant scope. Full serialized source snapshots before/after report runs matched.

## KPI

The endpoint now returns the full existing controlled 16-metric catalog. Values below are for the deterministic Tenant A date/outlet fixture.

| Metric | Expected | Actual | Result |
|---|---:|---:|---|
| TOTAL_SALES | 100 | 100 | PASS |
| NET_SALES | 99 | 99 | PASS |
| TOTAL_ORDERS | 1 | 1 | PASS |
| COMPLETED_ORDERS | 1 | 1 | PASS |
| CANCELLED_ORDERS | 0 | 0 | PASS |
| AVERAGE_ORDER_VALUE | 99 | 99 | PASS |
| TOTAL_DISCOUNTS | 10 | 10 | PASS |
| TOTAL_TAX | 9 | 9 | PASS |
| CAPTURED_PAYMENTS | 99 | 99 | PASS |
| REFUNDED_PAYMENTS | 0 | 0 | PASS |
| ACTIVE_CUSTOMERS | 1 | 1 | PASS |
| NEW_CUSTOMERS | 0 | 0 | PASS |
| LOW_STOCK_ITEMS | 0 | 0 | PASS |
| OPEN_PURCHASE_ORDERS | 0 | 0 | PASS |
| POINTS_EARNED | 0 | 0 | PASS |
| POINTS_REDEEMED | 0 | 0 | PASS |

Tenant/date/outlet filtering and source read-only snapshots passed.

## Execution History

Successful and failed execution rows were persisted. Authorized history list/detail requests returned the correct restaurant-scoped execution; cross-tenant details returned 404 and each tenant's list contained only its own rows. Failure details exposed `FAILED`, timestamps, `DATABASE_ERROR`, null result metadata, and zero row count. Successful rows contained result metadata and no error code.

## Source-Domain Mutation Check

Full serialized row snapshots, including timestamps and values, were captured before and after normal report execution, KPI, forced failure, recovery, and Procurement Summary. The following were unchanged by reporting: Orders; Payments; Inventory items, stock balances, and movements; suppliers, purchase orders/items, goods receipts/items; Customers; Loyalty transactions. Only Reporting execution/audit state changed.

## Audit

| Action/scenario | Persisted assertion | Result |
|---|---|---|
| Definition create | `CREATE`, REPORT_DEFINITION, resource ID, actor, organization/workspace/restaurant, restaurant scope, timestamp, sanitized metadata | PASS |
| Definition update | `UPDATE`, same persisted identity/scope fields | PASS |
| Definition deactivate | `DELETE`, same persisted identity/scope fields | PASS |
| Successful execution | `CREATE`, REPORT_EXECUTION, resource ID, actor, tenant IDs, outlet when applicable, timestamp, sanitized metadata | PASS |
| Failed execution | No successful REPORT_EXECUTION audit for failed resource | PASS |
| Denied authorization | `AUTHORIZATION_DENIED`, AUTHORIZATION domain, DENIED status persisted | PASS |
| Sanitization | Persisted metadata checked for authorization/JWT/password/refresh-token/secret/DB-credential/raw-SQL markers; no matches | PASS |

## OpenAPI

Reporting OpenAPI parity: 1 suite, 1 test passed. The parity check covers route/method inventory, bearer authentication, normalized errors, KPI date/outlet and report filter parameters, the 16 KPI codes, and the ReportingKpiResponse schema. Definition, execution, history, and metric request/response schemas now describe the existing route contracts. No timezone-only parameter was introduced.

## Regression

- Focused Reporting PostgreSQL/timezone/security/lifecycle/Procurement/failure/OpenAPI: 4 suites, 18 tests passed.
- Full backend Jest (`npm run server:test`): 55 suites passed, 6 existing environment-gated suites skipped; 172 tests passed, 40 skipped, 212 total. Reporting runtime was explicitly enabled; PostgreSQL-dependent Payments tests ran on 5432 and passed.
- Backend build/typecheck (`npm run server:build`): passed.
- Backend test typecheck (`npx tsc -p server/tsconfig.spec.json --noEmit`): passed.
- Client build (`npm run build:client`): passed. Existing warnings remain for the 500 KB initial bundle budget (779.02 KB) and POS/online-ordering stylesheet budgets.
- Reporting `sequelize.sync()` source search: no matches.

## Defects Fixed

- Completed Reporting KPI calculations from five to all 16 controlled metrics using existing report calculations and the same tenant/date/outlet filters.
- Fixed first controlled ReportDefinition creation so it no longer seeds the same catalog code before checking for duplicates.
- Persisted the execution outlet ID on successful execution audit records.
- Fixed Procurement counter SQL to match the existing quoted camelCase timestamp columns.
- Fixed oversized Procurement idempotency request hashes while preserving existing short base64 values.
- Added precise timezone boundary, full report/KPI result, two-tenant security, lifecycle/audit, failure/recovery, source snapshot, and OpenAPI assertions.
- Documented the business-date conversion and timezone resolution in the Reporting architecture guide.

## Remaining Limitations

- The original requested listener `localhost:55432` is still unavailable. This acceptance used `localhost:5432` only after the user explicitly authorized proceeding on the port where PostgreSQL is running. No test targeted another database; all 037C evidence is from the fresh database on 5432.
- Six unrelated environment-gated Jest suites remain skipped by their existing configuration; no Reporting acceptance suite was skipped.
- Client bundle and stylesheet budget warnings remain warnings and do not fail the build.

## Final Assessment

COMPLETE

All applicable runtime, security, tenant, lifecycle, failure/recovery, Procurement, seven-report, KPI/history, timezone, read-only, audit, OpenAPI, migration, regression, typecheck, and build checks passed against fresh `restaurant_reporting_037c` on the user-approved `localhost:5432` server. The original port difference is explicitly recorded; no Prompt 038 work was started.
