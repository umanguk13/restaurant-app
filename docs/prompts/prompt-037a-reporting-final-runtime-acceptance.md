# Prompt 037A - Reporting Final Runtime Acceptance

## Status

PARTIAL

The acceptance-only failure-injection seam and unit verification were added. The required isolated PostgreSQL run could not start because `localhost:55432` refused connections. No migrations or fixture data were applied to the requested acceptance database; no earlier `restaurant_reporting_037` result is counted as 037A evidence.

## PostgreSQL

- Version: PostgreSQL 18.6 is recorded by the previous 037 report for its `localhost:55432` server. The 037A endpoint did not accept a connection, so its live version was not independently verified.
- Host: `localhost`
- Port: `55432`
- Database: `restaurant_reporting_037a` (not confirmed created on the specified server; connection refused)
- Migration up/down/re-up: NOT RUN; blocked before connection.
- Migration count: 14 migrations are registered in the migration runner. Applied count on 037A: not verified.
- `sequelize.sync()` usage: not used by the reporting migration/runtime implementation. Migrations use the explicit migration runner.
- Isolated test target: the reporting PostgreSQL runtime fixture now defaults to `restaurant_reporting_037a`, not the older 037 database.

## Security Matrix

No live HTTP security scenario in this table was verified against PostgreSQL. The prior 037 report's limited results are not reused as acceptance evidence.

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Missing auth | normalized 401; request ID; no SQL/secrets/stack | Not run against 037A | NOT VERIFIED |
| Malformed auth | normalized 401; request ID; no SQL/secrets/stack | Not run against 037A | NOT VERIFIED |
| Invalid auth | normalized 401; request ID; no SQL/secrets/stack | Not run against 037A | NOT VERIFIED |
| Expired auth | normalized 401; request ID; no SQL/secrets/stack | Not run against 037A | NOT VERIFIED |
| Inactive user | normalized auth denial | Not run against 037A | NOT VERIFIED |
| Missing capability | normalized 403; no mutation or execution side effect | Not run against 037A | NOT VERIFIED |
| Unrelated capability | normalized 403; no mutation or execution side effect | Not run against 037A | NOT VERIFIED |
| Wrong organization | authenticated scope remains authoritative; foreign resource rejected | Not run against 037A | NOT VERIFIED |
| Wrong workspace | authenticated scope remains authoritative; foreign resource rejected | Not run against 037A | NOT VERIFIED |
| Wrong restaurant | authenticated scope remains authoritative; foreign resource rejected | Not run against 037A | NOT VERIFIED |
| Wrong outlet | foreign outlet rejected/constrained to authorized restaurant | Not run against 037A | NOT VERIFIED |
| Cross-tenant resource | foreign definition/execution rejected | Not run against 037A | NOT VERIFIED |
| Client body override | authenticated scope remains authoritative | Not run against 037A | NOT VERIFIED |
| Client query override | authenticated scope remains authoritative | Not run against 037A | NOT VERIFIED |
| Client header override | authenticated scope remains authoritative | Not run against 037A | NOT VERIFIED |

The existing reporting routes use centralized authentication and authorization middleware. Route-level implementation inspection is not a substitute for this required persisted two-tenant matrix.

## Definition Lifecycle

The existing implementation provides create, read, update, and deactivate (DELETE maps to INACTIVE); definitions are restaurant-scoped. Creation accepts controlled catalog codes and rejects SQL/query definitions. Duplicate codes are rejected. The following runtime outcomes are NOT VERIFIED on 037A: create/read/update/deactivate audit records, duplicate code, malformed definition, SQL rejection, inactive execution, and cross-tenant update/delete/execute rejection. No lifecycle runtime test ran because PostgreSQL was unavailable.

## Failure Injection

- Forced failure: added after the execution row is created and transitioned to RUNNING. Activation requires `NODE_ENV=test`, `REPORTING_RUNTIME=1`, and `REPORTING_FORCE_EXECUTION_FAILURE=1`; normal production configuration cannot activate it.
- Persisted execution row / FAILED status / `errorCode`: verified with mocked persistence in a unit test; NOT verified against PostgreSQL.
- No false result metadata: unit test verified `rowCount=0`, null result metadata, and a normalized `DATABASE_ERROR` response contract.
- No source-domain mutation: the injection occurs before report SQL, but source-table before/after snapshots were not run against PostgreSQL.
- Successful recovery: unit test verified the next execution completes after disabling the injection. PostgreSQL recovery was not verified.
- Audit: unit test verified the failed run does not emit the successful execution audit. Persisted audit assertion is NOT VERIFIED.
- Execution now records the explicit `PENDING -> RUNNING -> FAILED/COMPLETED` updates.

## Procurement Fixture

No real purchase order and posted partial goods receipt fixture could be created on 037A. The report calculation now reads ordered/accepted-received quantities and unit cost from existing purchase-order items; an isolated service unit test verifies its expected mapping and outlet/supplier query filters, but does not establish persisted PostgreSQL values.

| Measure | Expected | Actual | Result |
|---|---:|---:|---|
| PO count | 1 | Unit aggregate mapping: 1; PostgreSQL fixture not run | PARTIAL |
| Ordered quantity | 30 (10 + 20) | Unit aggregate mapping: 30; PostgreSQL fixture not run | PARTIAL |
| Ordered item value | 200 | Unit aggregate mapping: 200; PostgreSQL fixture not run | PARTIAL |
| Received quantity | 26 (6 + 20) | Unit aggregate mapping: 26; PostgreSQL fixture not run | PARTIAL |
| Received value | 160 | Unit aggregate mapping: 160; PostgreSQL fixture not run | PARTIAL |
| Outstanding quantity | 4 | Unit aggregate mapping: 4; PostgreSQL fixture not run | PARTIAL |
| Outstanding value | 40 | Unit aggregate mapping: 40; PostgreSQL fixture not run | PARTIAL |

`orderedValue` continues to represent the persisted purchase-order total. `orderedItemValue`, `receivedValue`, and `outstandingValue` are the line-item quantity-times-unit-cost aggregates. Supplier and outlet filters were verified in the service unit test only; persisted filter behavior is NOT VERIFIED.

## Timezone

- Configured timezone: Restaurant and outlet settings contain timezone fields; no runtime timezone conversion is applied by reporting today.
- Date range: report predicates compare source timestamps against the submitted date at timestamp midnight and an exclusive next-day bound.
- Records around local midnight: not created or tested.
- Expected: dateFrom/dateTo include records according to the configured restaurant business timezone, with exact boundary behavior.
- Actual: not verified for Asia/Kolkata or another non-UTC timezone.
- Limitation: reporting currently uses database/session timestamp boundaries rather than converting the requested business-day boundaries using restaurant timezone. No new global timezone subsystem was introduced. Acceptance remains PARTIAL until supported behavior is demonstrated or the documented requirement is otherwise met.

## Audit

The reporting service calls centralized audit for definition create/update/deactivate and successful execution. Failed execution is not recorded as a successful business audit. Sanitized metadata and actor/tenant scope are implemented in the service path, but persisted per-action assertions were not executed on 037A.

| Action | Expected persisted assertion | Actual | Result |
|---|---|---|---|
| Definition create | action/entity/id/actor/tenant/timestamp/sanitized metadata | Not run | NOT VERIFIED |
| Definition update | action/entity/id/actor/tenant/timestamp/sanitized metadata | Not run | NOT VERIFIED |
| Definition activate/deactivate/delete | action/entity/id/actor/tenant/timestamp/sanitized metadata | Not run | NOT VERIFIED |
| Successful execution | execution audit with correct scope and row metadata | Not run | NOT VERIFIED |
| Failed execution | no misleading successful business audit | Unit test confirms no audit call; persistence not checked | PARTIAL |
| Denied requests | AUTHORIZATION/DENIED event where policy applies | Not run | NOT VERIFIED |
| Sanitization | no JWT/header/password/refresh token/secret/DB credential/raw SQL | Not run against persisted records | NOT VERIFIED |

## Report Correctness

The previous 037 report records seven report calculations and KPI/history checks on its older database. Those results are retained as historical 037 evidence only and are not treated as 037A acceptance results. The required fresh-database regression is NOT VERIFIED.

| Report/result | 037A expected vs actual | Result |
|---|---|---|
| SALES_SUMMARY | Not run | NOT VERIFIED |
| ORDER_SUMMARY | Not run | NOT VERIFIED |
| PAYMENT_SUMMARY | Not run | NOT VERIFIED |
| INVENTORY_SUMMARY | Not run | NOT VERIFIED |
| PROCUREMENT_SUMMARY | Not run | NOT VERIFIED |
| CUSTOMER_SUMMARY | Not run | NOT VERIFIED |
| LOYALTY_SUMMARY | Not run | NOT VERIFIED |
| KPI endpoint | Not run on 037A | NOT VERIFIED |
| Execution history | Not run on 037A | NOT VERIFIED |
| Date boundary | Not run on 037A | NOT VERIFIED |
| SQL injection/query payload rejection | Not run on 037A | NOT VERIFIED |
| Source-domain read-only snapshots | Not run | NOT VERIFIED |

## OpenAPI

Reporting OpenAPI parity: 1 suite, 1 test passed as part of the focused run. Existing endpoint parity remains intact; no endpoint was added by 037A.

## Regression

- Focused reporting failure-injection/Procurement aggregation, OpenAPI, and authorization middleware: 3 suites passed, 7 tests passed.
- Reporting PostgreSQL runtime: explicitly enabled against `localhost:55432/restaurant_reporting_037a`; 1 suite failed, 2 tests failed during connection setup (`ECONNREFUSED`). No test reached fixture setup.
- Full backend Jest: 51 suites passed, 7 skipped, 2 failed; 152 tests passed, 42 skipped, 5 failed. Both failing suites are existing Payments PostgreSQL runtime/concurrency suites blocked by the same unavailable `localhost:55432` server. One Payments runtime teardown also reports an undefined manager after the connection setup failure.
- Skipped suites: 7 in the full Jest run; existing environment-gated suites. The reporting runtime was explicitly enabled and was not converted into a skip.
- Backend source build/typecheck (`npm run server:build`): passed.
- Backend test-source typecheck (`npx tsc -p server/tsconfig.spec.json --noEmit`): passed.
- Client build (`npm run build:client`): passed with existing initial-bundle and POS/online-ordering style budget warnings.

## Defects

- Added an acceptance-only execution failure trigger gated by test mode and explicit runtime environment variables, plus a focused failure/recovery unit test.
- Changed execution creation to persist PENDING before transitioning to RUNNING.
- Changed the PostgreSQL reporting fixture's fallback target from stale `restaurant_reporting_037` to isolated `restaurant_reporting_037a`.
- Added PROCUREMENT_SUMMARY aggregates for ordered, accepted-received, and outstanding item quantities/values using existing source-domain purchase-order item rows, plus a focused expected-value/filter test.
- Identified that current reporting date predicates do not convert restaurant-local business-day boundaries. Not changed because the prompt disallows inventing a timezone subsystem; it remains an acceptance gap.

## Remaining Limitations

- The required `localhost:55432` PostgreSQL service is unavailable from this environment. The requested database migration up/down/re-up, two-tenant fixture, runtime security/capability matrix, definition lifecycle, persisted failure assertions, Procurement fixture, timezone boundaries, audit assertions, source-domain snapshots, and 037A report correctness remain unverified.
- Procurement aggregate mapping and filter construction pass a service unit test, but exact persisted Procurement totals and filters still need the required real PostgreSQL fixture.
- Reporting date predicates currently use timestamp bounds without configured restaurant timezone conversion.
- Full backend Jest is not green because database-dependent Payments suites cannot connect to the unavailable PostgreSQL service.

## Final Assessment

PARTIAL

The acceptance gate is not met. No COMPLETE claim is made; the PostgreSQL runtime and multiple required correctness/security checks remain unverified, and Procurement quantity/value and configured-timezone behavior are not implemented by the current reporting calculation path.
