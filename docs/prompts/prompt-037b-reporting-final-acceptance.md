# Prompt 037B - Reporting Final Acceptance

## Status

PARTIAL

The reporting date predicates now resolve the configured business timezone and use PostgreSQL `AT TIME ZONE` to compare local calendar-day boundaries with stored timestamp instants. Focused tests, OpenAPI parity, typechecks, and builds pass. PostgreSQL at `localhost:55432` remains unreachable, so the fresh `restaurant_reporting_037b` database was not created, no migration was applied, and none of the required persisted HTTP/security/audit/source-domain acceptance scenarios ran. No prior 037/037A database results are counted as 037B evidence.

## PostgreSQL

- Version: unavailable; no connection could be established to inspect the server version.
- Host: `localhost`
- Port: `55432`
- Database: `restaurant_reporting_037b` (not created; the listener was unavailable)
- Reachability: `Test-NetConnection -ComputerName localhost -Port 55432 -InformationLevel Quiet` returned `False`. Both `::1:55432` and `127.0.0.1:55432` refused connections. The explicit reporting runtime Jest attempt failed with `SequelizeConnectionRefusedError` during setup, before fixtures ran.
- Migration up/down/re-up: NOT RUN. Per instruction, no database creation or migration was attempted while the server was unreachable.
- Migration count: 14 migration definitions are registered in the migration runner; applied count on 037B is NOT VERIFIED.
- `sequelize.sync()` usage: not used by the implementation; schema changes are migration-runner based.
- Runtime fixture default: reporting PostgreSQL fixture now defaults to `restaurant_reporting_037b`.

## Timezone

- Configured timezone source: active `outlet_settings.timezone` and `restaurant_settings.timezone`; no new configuration was added.
- Resolution rules: an outlet-filtered report first looks up the outlet by both outlet ID and authenticated restaurant ID, then uses that outlet's active settings timezone if present. Otherwise it falls back to active restaurant settings, then the existing `restaurants.timezone`, then `UTC`. Restaurant-level reports use restaurant settings, then the restaurant entity, then `UTC`. A foreign outlet cannot supply the timezone.
- Conversion: date predicates use `CAST(date AS DATE)::timestamp AT TIME ZONE :businessTimezone`. The exclusive upper bound applies the same conversion to the calendar day after `dateTo`. PostgreSQL resolves IANA timezone rules and compares the resulting absolute `timestamptz` boundaries with existing source timestamps; source records are not updated.
- Configured timezone used by the unit test: `Asia/Kolkata` on outlet settings; restaurant setting was `UTC` to prove outlet precedence. SQL shape and bound timezone were asserted. A real settings row/query was NOT run.
- Boundary fixture: NOT created; no persisted source rows exist in a 037B acceptance database.

| Range/scenario | Expected for Asia/Kolkata | Actual runtime result | Result |
|---|---|---|---|
| Local date `2026-01-01`, same-day | `[2025-12-31T18:30:00Z, 2026-01-01T18:30:00Z)` | PostgreSQL unavailable | NOT VERIFIED |
| Record A, `2025-12-31T18:29:59.999Z` | Excluded from Jan 1; included Dec 31 | Not run | NOT VERIFIED |
| Record B, `2025-12-31T18:30:00Z` | Included Jan 1; excluded Dec 31 | Not run | NOT VERIFIED |
| Record C, `2025-12-31T18:30:00.001Z` | Included Jan 1; excluded Dec 31 | Not run | NOT VERIFIED |
| Previous day, `2025-12-31` | Includes A only from the three boundary records | Not run | NOT VERIFIED |
| Next day, `2026-01-02` | Includes none of the three boundary records | Not run | NOT VERIFIED |
| Cross-day, `2025-12-31` through `2026-01-01` | Includes A, B, and C | Not run | NOT VERIFIED |

## Authentication Matrix

All scenarios require real HTTP requests against a fresh PostgreSQL-backed fixture. None ran because PostgreSQL was unavailable. The centralized error middleware and auth middleware were not changed by this prompt.

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Missing token | Normalized 401 with requestId, code/message/details; no SQL or secrets | Not run | NOT VERIFIED |
| Malformed token | Normalized 401; no JWT, credentials, or stack trace in response | Not run | NOT VERIFIED |
| Invalid token | Normalized 401; no JWT, credentials, or stack trace in response | Not run | NOT VERIFIED |
| Expired token | Normalized 401; no JWT, credentials, or stack trace in response | Not run | NOT VERIFIED |
| Inactive user | Normalized authentication denial | Not run | NOT VERIFIED |

## Authorization Matrix

The focused centralized authorization middleware test passed, but the required per-reporting-route HTTP matrix was not run.

| Route family | Authorized | Missing capability | Unrelated capability | Inactive user |
|---|---|---|---|---|
| Definition list/create/read/update/deactivate | Not run | Not run | Not run | Not run |
| Report execute | Not run | Not run | Not run | Not run |
| Execution list/read | Not run | Not run | Not run | Not run |
| Metric list/read | Not run | Not run | Not run | Not run |
| KPI read | Not run | Not run | Not run | Not run |
| Denied mutation side effects | No definition/execution/source mutation expected | Not run | Not run | Not run |

**Result:** NOT VERIFIED against the 037B runtime.

## Tenant Matrix

No two-tenant fixture or persisted resource was created on 037B.

| Credentials/resource scenario | Expected | Actual | Result |
|---|---|---|---|
| Tenant A credentials → Tenant A resource | Allowed | Not run | NOT VERIFIED |
| Tenant A credentials → Tenant B resource | Rejected | Not run | NOT VERIFIED |
| Tenant B credentials → Tenant A resource | Rejected | Not run | NOT VERIFIED |
| Wrong organization | Rejected; authenticated scope remains authoritative | Not run | NOT VERIFIED |
| Wrong workspace | Rejected; authenticated scope remains authoritative | Not run | NOT VERIFIED |
| Wrong restaurant | Rejected; authenticated scope remains authoritative | Not run | NOT VERIFIED |
| Wrong outlet | Rejected/constrained to authenticated restaurant | Not run | NOT VERIFIED |
| Cross-tenant definition | Rejected | Not run | NOT VERIFIED |
| Cross-tenant execution | Rejected | Not run | NOT VERIFIED |
| Body/query/header scope override | Cannot override authenticated JWT context | Not run | NOT VERIFIED |

## Definition Lifecycle

CREATE, READ, UPDATE, and DEACTIVATE/DELETE are implemented in the reporting service, but no lifecycle operation was executed against PostgreSQL 037B.

| Check | Expected | Actual | Result |
|---|---|---|---|
| Create/read/update/deactivate | Authorized lifecycle succeeds | Not run | NOT VERIFIED |
| Duplicate code | Conflict response; no extra definition | Not run | NOT VERIFIED |
| Malformed definition | Validation rejection | Not run | NOT VERIFIED |
| Arbitrary SQL/query | Rejected | Not run | NOT VERIFIED |
| Inactive definition execution | Rejected; no execution side effect | Not run | NOT VERIFIED |
| Cross-tenant update/delete/execute | Rejected | Not run | NOT VERIFIED |
| Persisted lifecycle audit rows | Correct action, entity, actor, scope, timestamp, sanitized metadata | Not run | NOT VERIFIED |

## Failure Injection

The existing seam is limited to `NODE_ENV=test`, `REPORTING_RUNTIME=1`, and `REPORTING_FORCE_EXECUTION_FAILURE=1`. The focused unit test verifies failure state mapping and recovery using mocked persistence. The required PostgreSQL runtime test did not reach setup.

| Check | Expected | Actual | Result |
|---|---|---|---|
| State progression | `PENDING → RUNNING → FAILED` | Unit mock verifies RUNNING then FAILED updates; persisted state not tested | PARTIAL |
| Execution row retained | Row remains in database | PostgreSQL unavailable | NOT VERIFIED |
| `errorCode`, no result metadata | Error code present; no false result or row count | Unit mock verifies `DATABASE_ERROR`, null metadata, zero row count | PARTIAL |
| No source-domain mutation | Orders/Payments/Inventory/Procurement/Customers/Loyalty unchanged | No snapshots run | NOT VERIFIED |
| No successful execution audit | Failure must not be audited as success | Unit mock verifies no audit call | PARTIAL |
| Normalized HTTP failure | Error response has requestId and normalized error | PostgreSQL HTTP test not run | NOT VERIFIED |
| Recovery | Next run completes: `PENDING → RUNNING → COMPLETED` | Unit mock verifies successful recovery | PARTIAL |

## Procurement

Procurement Summary now aggregates line-item ordered/accepted-received/outstanding quantities and quantity-times-unit-cost values from existing purchase-order item source rows. Unit tests verify mapping and outlet/supplier filters; no PO/posted-receipt fixture was persisted on 037B.

| Measure | Expected fixture | Actual | Result |
|---|---:|---:|---|
| PO count | 1 | Unit mapping: 1; PostgreSQL fixture not run | PARTIAL |
| Ordered quantity | 30 | Unit mapping: 30; PostgreSQL fixture not run | PARTIAL |
| Ordered value (item value) | 200 | Unit mapping: 200; PostgreSQL fixture not run | PARTIAL |
| Received quantity | 26 | Unit mapping: 26; PostgreSQL fixture not run | PARTIAL |
| Received value | 160 | Unit mapping: 160; PostgreSQL fixture not run | PARTIAL |
| Outstanding quantity | 4 | Unit mapping: 4; PostgreSQL fixture not run | PARTIAL |
| Outstanding value | 40 | Unit mapping: 40; PostgreSQL fixture not run | PARTIAL |
| Supplier and outlet filters | Only matching purchase orders | Unit query/replacements assertions pass; persisted query not run | PARTIAL |

`orderedValue` continues to represent the persisted purchase-order total; `orderedItemValue` is the sum of ordered quantity times unit cost.

## Seven Reports

No report was executed on a fresh 037B database. Therefore none of the prior 037/037A outputs count here.

| Report | Expected vs actual on 037B | Result |
|---|---|---|
| SALES_SUMMARY | Not run | NOT VERIFIED |
| ORDER_SUMMARY | Not run | NOT VERIFIED |
| PAYMENT_SUMMARY | Not run | NOT VERIFIED |
| INVENTORY_SUMMARY | Not run | NOT VERIFIED |
| PROCUREMENT_SUMMARY | Not run against PostgreSQL | NOT VERIFIED |
| CUSTOMER_SUMMARY | Not run | NOT VERIFIED |
| LOYALTY_SUMMARY | Not run | NOT VERIFIED |

## KPI

KPI endpoint and exact metric values were not run against 037B. NOT VERIFIED.

## Audit

No persisted audit assertions were possible without PostgreSQL.

| Action/scenario | Required persisted assertion | Actual | Result |
|---|---|---|---|
| Definition create | Action/entity/id/actor/organization/workspace/restaurant/timestamp/sanitized metadata | Not run | NOT VERIFIED |
| Definition update | Same fields for update | Not run | NOT VERIFIED |
| Definition deactivate/delete | Same fields for deactivation | Not run | NOT VERIFIED |
| Successful execution | Correct execution entity and tenant scope | Not run | NOT VERIFIED |
| Failed execution | No misleading successful execution audit | Unit mock only | PARTIAL |
| Denied authorization | Existing AUTHORIZATION/DENIED policy where applicable | Not run | NOT VERIFIED |
| Sanitization | No JWT/header/password/refresh token/secret/DB credential/raw SQL | Not inspected in persisted rows | NOT VERIFIED |

## OpenAPI

Existing reporting OpenAPI parity suite passed: 1 suite, 1 test. The timezone change does not alter endpoint parameters or response shape; no OpenAPI contract change was required.

## Regression

- Focused reporting failure-injection, Procurement aggregation, timezone resolution, OpenAPI, and authorization tests: 3 suites passed, 8 tests passed.
- Reporting PostgreSQL runtime with `REPORTING_RUNTIME=1` and database target `restaurant_reporting_037b`: 1 suite failed, 2 tests failed during database connection setup. No fixture ran.
- Full backend Jest: 51 suites passed, 7 skipped, 2 failed; 153 tests passed, 42 skipped, 5 failed. Both failing suites are PostgreSQL-dependent Payments runtime/concurrency tests blocked by connection refusal at `localhost:55432`. The Payments runtime teardown also reports an undefined database manager after connection setup fails.
- Existing environment-gated skipped suites: 7. The reporting runtime suite was explicitly enabled and failed on setup; it was not skipped.
- Backend source build/typecheck (`npm run server:build`): passed.
- Backend test-source typecheck (`npx tsc -p server/tsconfig.spec.json --noEmit`): passed.
- Client build (`npm run build:client`): passed with existing bundle-size and POS/online-ordering stylesheet budget warnings.

## Builds

Backend build and typechecks passed. Client build passed with the warnings listed above.

## Defects

- Replaced database/session date interpretation with local business-date boundaries converted using PostgreSQL `AT TIME ZONE` for Orders, Payments, Customers, Loyalty, Procurement, and KPIs that reuse those reports.
- Added existing-settings timezone resolution: scoped active outlet settings override restaurant settings; restaurant settings and existing restaurant timezone are fallbacks, then UTC.
- Preserved existing timestamps and the reporting API contract; no new timezone configuration or subsystem was introduced.
- Updated reporting architecture documentation with scope resolution, UTC interval example, and the PostgreSQL timezone conversion behavior.
- Changed the reporting PostgreSQL fixture default to the fresh `restaurant_reporting_037b` database.

## Remaining Limitations

- PostgreSQL at `localhost:55432` is unavailable. The fresh database, migrations, persisted timezone-boundary records, two-tenant security matrix, lifecycle, failure persistence/recovery, Procurement fixture, seven report results, KPI/history, persisted audits, and source-domain before/after snapshots remain unverified.
- PostgreSQL version and applied migration count for 037B are unknown because no connection was possible.
- Full backend Jest is not green because two existing Payments suites require the unavailable PostgreSQL server.

## Final Assessment

PARTIAL

Timezone boundary SQL and settings resolution are implemented and unit-verified, but the acceptance requirement specifically requires PostgreSQL-backed boundary and end-to-end evidence. PostgreSQL was unavailable, so the strict completion gate is not met.
