# Prompt 040 - Workforce Leave Final Acceptance

## Status

**COMPLETE.** Prompt 040 Leave, Holidays, scheduling rules, attendance integration and calendar were implemented and verified against a fresh PostgreSQL database. No Prompt 041, payroll, frontend integration or external delivery work was started. Eight older opt-in PostgreSQL suites remain skipped by the repository's default backend command; they were independently closed in Prompt 038A and are not counted as passing in this run.

## Environment

Windows host and the working local PostgreSQL Docker listener. Runtime verification used `WORKFORCE_RUNTIME=1` and `WORKFORCE_LEAVE_RUNTIME=1`, with the existing database variables and test-only JWT secrets. Controlled rollback injection was restricted to `NODE_ENV=test` and these runtime flags.

## PostgreSQL Version/Host/Port

PostgreSQL **16.15** (Debian), `127.0.0.1:55438`, container `restaurant-notifications-038-db`. Server readiness passed. This is an infrastructure listener, not a reused Leave acceptance database.

## Scratch Database

Fresh `restaurant_workforce_040`, confirmed absent before creation. Created for this prompt and reset through the migration runner during verification. It remains available for inspection.

## Migration Results

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Fresh migration up/down/up | All registered migrations reapply | Up, down, up passed; 17 registered migrations applied | PASS |
| Leave schema | Six tables, UUID/FKs, exclusions and partial indexes | Six tables, 18 Leave indexes and two GiST exclusion constraints inspected | PASS |
| Attendance/assignment extensions | Linked ON_LEAVE records and override snapshots | Migration 017 columns persisted and verified via HTTP/SQL | PASS |

Migration: `017-create-workforce-leave`. `sequelize.sync()` was not used.

## Entities

`LeaveType`, `LeavePolicy`, `LeaveBalance`, `LeaveRequest`, `Holiday` and `WorkdayRule` extend the existing Workforce StaffProfile/User relationship. `ShiftAssignment` stores audited override metadata; `AttendanceRecord` links derived full-day ON_LEAVE rows to LeaveRequest and separately stores `approvedLeaveMinutes`. No payroll or duplicate identity entity exists. **PASS**.

## API Inventory

All APIs are authenticated under `/api/v1/workforce`:

| Family | Operations | Result |
|---|---|---|
| `/leave-types`, `/{id}`, `/{id}/deactivate` | POST/GET list, GET/PATCH detail, POST deactivate | PASS |
| `/leave-policies`, `/{id}`, `/{id}/deactivate` | POST/GET list, GET/PATCH detail, POST deactivate | PASS |
| `/leave-balances`, `/{id}` | POST/GET list, GET/PATCH detail | PASS |
| `/leave-requests`, `/{id}` | POST/GET list, GET/PATCH detail | PASS |
| `/leave-requests/{id}/submit|approve|reject|cancel` | POST lifecycle commands | PASS |
| `/holidays`, `/{id}` | POST/GET list, GET/PATCH/DELETE detail (soft deactivation) | PASS |
| `/workday-rules`, `/{id}` | POST/GET list, GET/PATCH/DELETE detail (soft deactivation) | PASS |
| `/shift-assignments/override` | POST authorized reasoned override | PASS |
| `/calendar` | GET bounded, paginated source aggregation | PASS |

## Authentication

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Missing, malformed, invalid, expired bearer token on seven Leave read families | Denied | HTTP 401 for each family | PASS |
| Inactive User token | Denied | HTTP 403 for each family | PASS |

## Authorization

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Authenticated manager with matching capabilities | Operations succeed in own restaurant | Leave, holiday, workday, override, calendar and balance HTTP flows succeeded | PASS |
| User with unrelated Orders read capability | Cannot read/mutate Leave | HTTP 403 on all seven read families, leave create and override | PASS |
| Denial audit | Persisted centralized record | 179 Workforce-related `AUTHORIZATION_DENIED` records after repeated acceptance/regression runs | PASS |

Capabilities are seeded without auto-granting: `workforce-leave-types` (READ, CREATE, UPDATE, DEACTIVATE), `workforce-leave-policies` (READ, CREATE, UPDATE, DEACTIVATE), `workforce-leave-balances` (READ, CREATE, UPDATE), `workforce-leave-requests` (READ, CREATE, UPDATE, SUBMIT, APPROVE, REJECT, CANCEL), `workforce-holidays` and `workforce-workday-rules` (READ, CREATE, UPDATE, DELETE), `workforce-schedule` (OVERRIDE), and `workforce-calendar` (READ), using existing ownership scopes.

## Tenant Isolation

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Tenant B reads Tenant A leave resources | Not found | Type/request detail HTTP 404 | PASS |
| A supplies B outlet | Rejected | Holiday create/list and calendar query HTTP 404 | PASS |
| Wrong organization/workspace headers | Cannot widen token context | A-only list results | PASS |
| Wrong restaurant header; foreign body/query tenant fields | Denied | 403 header; 400 body/query validation | PASS |
| Database lineage | No cross-restaurant references | Six ownership/orphan SQL queries returned zero violations | PASS |

## Leave Types

Custom type create, detail/list, update and deactivate passed. Duplicate active codes have a partial unique index. An inactive type rejected a new request with 409. Type flags enforce reason, half-day/hourly support and duration. **PASS**.

## Policies

Effective-dated create, detail/update/deactivate, date validation, max duration and notice checks passed. PostgreSQL excluded an overlapping active policy with 409. Updating a policy did not recalculate an already approved request. **PASS**.

## Balances

PostgreSQL NUMERIC(12,4) and a generated `availableDays` column preserved `allocated + carried - used - pending`. Creation/update use SHA-256 idempotency; row locks serialize transitions. An explicitly negative-allowing policy yielded -1.0000 correctly; SQL found zero unauthorized negative balances. **PASS**.

## Leave Requests

Draft create/edit, pagination and filters, invalid date/reason/notice, full/half/hourly duration, max days, overlapping request denial, same-key replay and different-payload 409 were exercised over HTTP. Half day required a four-hour window; hourly 120 minutes consumed 0.2500 days. **PASS**.

## Approval/Rejection/Cancellation

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Submit two-day draft | Pending +2, available 8 | HTTP PENDING; PostgreSQL pending 2.0000/available 8.0000 | PASS |
| Approve | Pending to used | Pending 0, used 2, available 8 | PASS |
| Reject another pending request | No used increase; pending released | REJECTED; available unchanged | PASS |
| Cancel approved | Used restored and derived ON_LEAVE removed | CANCELLED; used/pending 0, available 10; linked rows removed | PASS |
| Rejected terminal | No further approval/cancel | HTTP 409 | PASS |

## Holidays

Restaurant-wide and outlet-specific creation, list/filter, detail/update and soft deactivation passed. Same-scope/date duplicate returned 409; a foreign outlet returned 404. Holiday creation did not synthesize attendance. **PASS**.

## Workday Rules

Restaurant Sunday closure and outlet-specific override were created, updated and deactivated. Duplicate active scope/day returned 409; unknown default shift returned 404. Scheduling used the outlet rule when active and restaurant fallback after deactivation. **PASS**.

## Scheduling Validation

HTTP conflicts returned `WORKFORCE_SCHEDULE_CONFLICT` with reason/source/date for LEAVE, HOLIDAY, UNAVAILABLE and NON_WORKING_DAY. Overnight November 19 22:00–06:00 correctly identified the November 20 holiday. Existing active-staff, outlet assignment and PostgreSQL shift overlap checks remained enforced. **PASS**.

## Override

An explicit manager reason and `workforce-schedule.OVERRIDE` produced a shift with actor, reason and original holiday conflict snapshot plus audit. Same key replayed its ID, changed reason conflicted, unrelated capability was denied and shift overlap remained non-overridable. Controlled rollback left no assignment/idempotency entry. **PASS**.

## Attendance Integration

Approved full-day leave created linked ON_LEAVE attendance with null clock timestamps; check-in was denied with `APPROVED_LEAVE` and an independent persisted denial audit. Cancellation removed linked rows. Half-day leave blocked its own 09:00–13:00 window but permitted 13:00–17:00 attendance. Two-hour leave reduced worked minutes from 480 to 360 without adding a break or fake attendance; an Asia/Kolkata 08:00–12:00 interval similarly yielded 120 worked and 120 approved-leave minutes. **PASS**.

## Calendar

Bounded 31-day HTTP query returned SHIFT, LEAVE, HOLIDAY, AVAILABILITY and ATTENDANCE source events with IDs, source IDs, time/date, staff/outlet and status. Foreign tenant/outlet and restaurant-header overrides were rejected; unbounded range returned 400. No calendar copies were persisted. **PASS**.

## Idempotency

Leave request creation and submit/approve/reject/cancel, holiday create, balance create/update and override required `Idempotency-Key`. Same key/payload replayed original responses; changed payload returned 409. Ten concurrent same-key creations produced one request ID. Post-regression SQL found zero incomplete idempotency snapshots. **PASS**.

## Concurrency

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| 6-day and 5-day requests for 10-day balance | Cannot reserve both | One submit 200, one 409; available never negative | PASS |
| Ten approvals for ten reserved days | No lost updates | Ten 200; used 10.0000 and available 0.0000 | PASS |
| Ten same-key creations | One logical request | Ten 201 with one ID | PASS |
| Ten overlapping submissions | One pending | One 200/nine 409; pending 1.0000 | PASS |
| Ten distinct submissions for remaining two of three days | Exactly two reserve | Two 200/eight 409; available 0.0000 | PASS |

## Rollback

Test-only failures after transaction writes left no partial pending/used balances, leave state, linked ON_LEAVE records, holiday row, balance update, override assignment, success audit or idempotency snapshot. Retrying the original keys after removing the failure flag succeeded. **PASS**.

## Audit

Post-regression PostgreSQL counted 1,432 successful Leave/Policy/Balance/Request/Holiday/Rule/Override audits, ten denied approved-leave check-in audits and 179 capability denials across repeated runs. Successful/denied events retained actor, tenant, request and relevant before/after status; zero missing-context/secret-bearing audit rows were found. **PASS**.

## Database Integrity

SQL inspection returned zero orphan or cross-tenant types/policies/balances/requests/holidays/rules; zero inconsistent generated balances, unauthorized negative balances, overlapping pending/approved leave, duplicate active type/holiday scope and fake ON_LEAVE clock records; zero incomplete idempotency snapshots. **PASS**.

## Indexes

18 new Leave indexes cover active code/policy period, staff/year/type balances, leave staff/date/status and pending/approved lookup, restaurant/outlet holiday dates, and active workday scope. Two PostgreSQL exclusions protect overlapping active policies and full-day pending/approved leave. **PASS**.

## OpenAPI

Both existing Workforce and new Leave parity suites passed for path/method inventory, bearer security, request/response schemas, status/type enums, pagination/filter parameters, required idempotency headers and normalized 400/401/403/404/409/500 errors. **PASS**.

## Full Regression

Final `npm run server:test` with `WORKFORCE_RUNTIME=1` and `WORKFORCE_LEAVE_RUNTIME=1`: **62 suites passed, 207 tests passed, zero failures**. Eight pre-existing environment-gated domain suites (53 tests) remained skipped by this command; they were independently accepted in Prompt 038A, not counted as Prompt 040 passes. **PASS** for the configured full command and both Workforce PostgreSQL suites.

## Builds

`npm run server:build`: PASS. `npx tsc -p server/tsconfig.spec.json --noEmit`: PASS. `npm run build:client`: PASS with pre-existing initial-bundle and two component style-budget warnings.

## Defects Fixed

- Leave balance SQL bindings after multiplication originally caused PostgreSQL syntax errors; explicit NUMERIC casts fixed the transactional update.
- Migration 017 rollback handles earlier applied development versions missing newly introduced attendance columns.
- PostgreSQL exclusion errors normalize to 409, including overlapping policies.
- Original Workforce OpenAPI parity now admits a separately tested Leave subdomain rather than rejecting new paths.
- Overnight shifts inspect both local dates, while conflict responses identify the actual conflict date.
- Approved-leave check-in denials persist audit outside the rolled-back attendance transaction; non-UTC partial leave is deducted in the outlet timezone.

## Remaining Limitations

Payroll, salary, statutory tax, biometrics, external HR, external delivery, WebSockets/RabbitMQ/Redis, frontend UI/integration and advanced AI scheduling remain explicitly out of scope. The eight older backend runtime suites still require their independent opt-in environments as documented by Prompt 038A. A calendar query is deliberately limited to 31 days, bounded pagination and 1,000 rows per source so it never silently truncates the feed. No Prompt 041 work was started.

## Files Changed

- `server/src/modules/workforce/domain/schedule-conflict.ts`, `application/leave.ts`, `application/scheduling.ts`, `application/calendar.ts`, `application/shifts.ts`, `application/attendance.ts`, `infrastructure/leave-models.ts`, `infrastructure/models.ts`, `infrastructure/migrations/017-create-workforce-leave.ts`, `presentation/leave-routes.ts`, `presentation/routes.ts`
- `server/src/modules/access/domain/entities.ts`, `capabilities.ts`; `server/src/infrastructure/database/migration-runner.ts`, `model-bootstrap.ts`; `server/src/infrastructure/openapi/openapi.ts`, `workforce-leave.openapi.ts`; `server/src/routes/index.ts`; `server/src/middleware/error.middleware.ts`; `server/src/shared/errors/error-codes.ts`
- `server/tests/integration/workforce-leave.postgres.runtime.test.ts`; `server/tests/unit/workforce.schedule-conflict.test.ts`, `openapi.workforce-leave.test.ts`, `openapi.workforce.test.ts`
- `docs/architecture/workforce-leave.md`; `docs/prompts/prompt-040-workforce-leave-final-acceptance.md`

## Final Assessment

**COMPLETE** for Prompt 040 against the fresh PostgreSQL runtime and the configured backend/client gates. Do not start Prompt 041 as part of this request.