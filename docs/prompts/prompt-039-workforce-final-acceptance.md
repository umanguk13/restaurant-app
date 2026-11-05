# Prompt 039 - Workforce Final Acceptance

## Status

**COMPLETE.** All Prompt 039 checks below were exercised against a fresh PostgreSQL database, including migration up/down/up and real HTTP. No Prompt 040, payroll, delivery integration or frontend Workforce UI was started. The canonical backend command still has eight older opt-in PostgreSQL suites skipped by default; those were independently closed in Prompt 038A and are not represented as passing in the Prompt 039 command.

## Environment

Windows host; local Docker container `restaurant-notifications-038-db` served a fresh isolated `restaurant_workforce_039` PostgreSQL database. Runtime was enabled by `WORKFORCE_RUNTIME=1` and the database connection variables. Tests use their own JWT secrets and test-only rollback flag.

## PostgreSQL Version/Host/Port

PostgreSQL **16.15** (Debian), `127.0.0.1:55438`; readiness check passed. No old Workforce database was reused.

## Scratch Database

`restaurant_workforce_039` was confirmed absent before creation, migrated and reset through the registered runner. Later runtime reruns used migration down/up, not `sequelize.sync()`. The database remains available for inspection.

## Migration Results

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Migration up/down/up on fresh database | All registered migrations reapply | Up, down and up passed; 16 migration rows after final run | PASS |
| Workforce schema | 12 owned tables and tenant constraints | 12 tables, UUID/FK/unique constraints, 24 indexes inspected in PostgreSQL | PASS |
| Overlap enforcement | Concurrent assignments cannot overlap | PostgreSQL GiST exclusion constraint installed and tested with ten requests | PASS |

Migration: `016-create-workforce`.

## Domain Entities

`StaffProfile` links an existing User to a restaurant without conferring application roles. The migration also provides `StaffOutletAssignment`, `StaffDepartment`, `StaffJobTitle`, `ShiftDefinition`, `ShiftAssignment`, `AttendanceRecord`, `AttendanceBreak`, `AttendanceCorrection`, `StaffAvailability`, a restaurant employee-number counter and Workforce idempotency records. Department/job title records are operational, not authorization assignments. **PASS**.

## API Inventory

All routes are versioned under `/api/v1/workforce`:

| Family | Implemented operations | Result |
|---|---|---|
| `/staff`, `/staff/{id}` | POST/GET list, GET/PATCH detail, deactivate/reactivate | PASS |
| `/staff/{id}/outlets`, `/{assignmentId}` | POST/GET, PATCH/DELETE | PASS |
| `/departments`, `/job-titles`, `/{id}` | GET/POST, PATCH/DELETE (deactivate) | PASS |
| `/shifts`, `/shifts/{id}`, `/deactivate` | POST/GET list, GET/PATCH detail, POST deactivate | PASS |
| `/shift-assignments`, `/{id}`, `/confirm`, `/cancel`, `/no-show` | POST/GET list, GET/PATCH detail, POST transitions | PASS |
| `/attendance`, `/{id}`, `/check-in`, `/check-out`, `/status` | GET list/detail; POST clock and non-clock commands | PASS |
| `/attendance/{id}/breaks`, `/start`, `/{breakId}/end`, `/correction` | GET, POST start/end, PATCH correction | PASS |
| `/staff/{id}/availability`, `/{availabilityId}` | GET/POST, PATCH/DELETE | PASS |

## Authentication

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Missing, malformed, invalid or expired bearer token | Rejected | 401 over real Staff HTTP route | PASS |
| Inactive User with previously issued token | Rejected | 403 over real Staff HTTP route | PASS |

The existing authentication middleware is shared by every Workforce route.

## Authorization

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Manager with Workforce capabilities | Allowed within assigned restaurant | Staff, catalog, shift, attendance and correction HTTP flows passed | PASS |
| User with unrelated Orders read capability | Denied | 403 on 18 tested Workforce route shapes; row counts unchanged | PASS |
| Outlet-A1-only attendance capability | A1 succeeds; A2 rejected | A1 check-in/list/checkout succeeded; A2 header/body denied 403, query denied 404 | PASS |
| STAFF-sourced timecard | Linked User only | Another attendance-capable user received 403 on check-in/checkout | PASS |

Capabilities are seeded but not granted automatically: `workforce-staff` (READ, CREATE, UPDATE, DEACTIVATE); `workforce-outlet-assignments` (READ, CREATE, UPDATE, DELETE); `workforce-departments` and `workforce-job-titles` (READ, CREATE, UPDATE, DELETE); `workforce-shifts` (READ, CREATE, UPDATE, DEACTIVATE); `workforce-shift-assignments` (READ, CREATE, UPDATE, CONFIRM, CANCEL, NO_SHOW); `workforce-attendance` (READ, CHECK_IN, CHECK_OUT, UPDATE, CORRECT); `workforce-availability` (READ, CREATE, UPDATE, DELETE), each following existing ownership scopes. Job titles did not create UserRoleAssignment rows.

## Tenant Isolation

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| A uses B User or outlet | Rejected | 404; no staff row created | PASS |
| B reads A staff | No A data | Empty B list | PASS |
| Foreign organization/workspace header | JWT/authorization remains authoritative | Results stayed within A | PASS |
| Foreign restaurant header/body/query override | Rejected | 403 header; 400 body/query extra fields | PASS |
| Foreign outlet in attendance list/detail/mutation | No cross-outlet access | 404/403 as applicable; no mutation | PASS |

## Staff Lifecycle

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Create/update/deactivate/reactivate | Persisted under restaurant with employee number | HTTP 201/200, list excludes personal contact fields | PASS |
| Ten concurrent creations | Ten distinct `EMP-` numbers | 10/10 HTTP 201; ten unique numbers | PASS |
| Job title assignment | No auth role grant | Updated profile; zero UserRoleAssignment for staff User | PASS |

## Outlet Assignment

Primary assignment is created atomically with profile. Secondary assignment create/update and cross-tenant rejection passed; duplicate active assignment, primary flag mutation and primary deletion returned conflict. Effective dates are checked by scheduling and attendance. **PASS**.

## Shift Definition

Same-day and overnight calculation unit tests passed. PostgreSQL HTTP proved create, update, deactivate, invalid HH:mm/cross-midnight rejection and duplicate active code conflict. Outlet-local Kolkata 09:00–17:00 snapshot became 03:30–11:30 UTC. **PASS**.

## Shift Assignment

HTTP proved date snapshot stability after template update, active staff/outlet and active shift checks, confirm/cancel/no-show transitions, and 1 success plus 9 conflicts for ten overlapping assignments. PostgreSQL exclusion index prevents concurrent overlap. Ten same-key concurrent requests replayed one ID. **PASS**.

## Attendance

HTTP proved check-in, duplicate-open rejection, check-out, check-out without valid check-in rejection, late/early/overtime calculations, local attendance date, and bounded history/detail with scheduled, worked, break, late, early-leave and overtime minutes. ABSENT, HALF_DAY, ON_LEAVE and OFF_DAY persist without fabricated clock timestamps; an absence blocks same-date check-in but not later dates. **PASS**.

## Breaks

Start/end, duration, duplicate-open rejection, backdated overlap rejection, checkout while break open rejection, closed-attendance rejection and same-key replay all passed on PostgreSQL. Forced start/end failures left no partial break or idempotency record. **PASS**.

## Corrections

Authorized closed-record correction recalculated worked/overtime minutes and persisted actor, reason and before/after snapshots. Invalid negative-time correction returned 400; unrelated-capability correction returned 403 and produced denial audit. **PASS**.

## Availability

Recurring weekday and effective-range availability was created, listed, updated and deleted over HTTP, with validated times and dates. It is informational; advanced scheduling optimization or automatic assignment rejection is intentionally outside this foundation. **PASS**.

## Overtime Calculation

UTC elapsed minus closed breaks and scheduled threshold was verified: 09:15–18:00 minus 30 minutes produced 495 worked minutes in a 480-minute shift; HTTP overnight checkout produced 483 worked/3 overtime minutes, and correction reduced this to 473/0. No money or wages are calculated. **PASS**.

## Idempotency

SHA-256 keys and original response snapshots persist transactionally for shift-assignment creation, check-in/out, break start/end and non-clock statuses. Same-key replays (including after shift confirmation or attendance correction) returned the original response; changed payload returned 409. Ten simultaneous same-key shift assignments and check-ins each produced one logical record. **PASS**.

## Concurrency

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Ten staff creations | Ten unique numbers | Ten 201; ten unique numbers | PASS |
| Ten different-key check-ins for one staff | One open record | One 201, nine 409 | PASS |
| Ten same-key check-ins | One logical record | Ten 201 with one ID | PASS |
| Ten independent staff check-ins | No lost updates | Ten 201 with ten IDs | PASS |
| Ten overlapping assignments | No conflicting schedule | One 201, nine 409 | PASS |

## Rollback

Test-only injected failures after writes rolled back staff + number counter + primary outlet + audit; shift assignment + idempotency + audit; check-in/out + idempotency + audit; and break start/end + idempotency + audit. Recovery with the original key succeeded. **PASS**.

## Audit

Post-regression PostgreSQL recorded 150 successful WORKFORCE events and 48 centralized Workforce capability denials. Actor, organization, workspace, restaurant and request IDs were present on successful events; correction before/after values persisted. A SQL scan found zero missing-context or secret-bearing audit snapshots. **PASS**.

## Database Integrity

Post-regression queries returned zero orphan staff/assignments/shifts/attendance/breaks, zero tenant-lineage mismatches, zero incomplete idempotency snapshots, zero duplicate employee numbers/open clock attendance, zero overlapping active shifts, and zero negative scheduled/worked/break/late/early/overtime values. Non-clock statuses are excluded from the partial open-clock index. **PASS**.

## Indexes

PostgreSQL inspected 24 indexes across staff, outlet assignments, shift assignments, attendance, breaks, availability and idempotency. They include restaurant/status staff lookup, unique restaurant employee number, active/primary outlet uniqueness, GiST active shift overlap, date/staff attendance, one open clock event, one non-clock status per date, one open break, availability lookup and idempotency uniqueness. **PASS**.

## OpenAPI

Focused parity test passed for all implemented Workforce paths/methods, bearer security, normalized error contracts, request schemas, response envelopes, pagination bounds, status/type enums and required idempotency headers. **PASS**.

## Full Regression

Final `npm run server:test` with `WORKFORCE_RUNTIME=1`: **59 suites passed, 194 tests passed, 0 failed**. Eight other domains' pre-existing environment-gated PostgreSQL suites (53 tests) were skipped by default; their independent execution was accepted in Prompt 038A, not re-attributed to this Prompt 039 run. **PASS** for the configured canonical command and Workforce runtime; the skipped count is disclosed, not counted as passing now.

## Builds

`npm run server:build`: PASS. `npx tsc -p server/tsconfig.spec.json --noEmit`: PASS. `npm run build:client`: PASS with existing bundle and two component style-budget warnings.

## Defects Fixed

- Sequelize option-object reuse initially mapped unrelated columns to one field; each Workforce model attribute now gets its own options object.
- Joi was normalizing work dates to timestamps; date-only validation now preserves and validates actual calendar dates.
- PostgreSQL exclusion conflicts map to 409 rather than generic 503.
- Repeated runtime fixtures now use unique organization codes and emails so a full regression can run after standalone tests on the same database.
- Idempotency stores immutable response snapshots so later updates cannot alter a replay result.
- Outlet-only attendance, primary outlet consistency, backdated break overlaps, non-clock attendance status and scheduled minutes were verified and closed.

## Files Changed

- `server/src/modules/workforce/domain/time.ts`
- `server/src/modules/workforce/application/staff.ts`, `shifts.ts`, `attendance.ts`
- `server/src/modules/workforce/infrastructure/models.ts`, `migrations/016-create-workforce.ts`
- `server/src/modules/workforce/presentation/routes.ts`
- `server/src/modules/access/domain/entities.ts`, `capabilities.ts`; `server/src/modules/audit/domain/entities.ts`
- `server/src/infrastructure/database/migration-runner.ts`, `model-bootstrap.ts`
- `server/src/infrastructure/openapi/openapi.ts`, `workforce.openapi.ts`; `server/src/routes/index.ts`
- `server/tests/integration/workforce.postgres.runtime.test.ts`; `server/tests/unit/workforce.time.test.ts`, `openapi.workforce.test.ts`
- `docs/architecture/workforce.md`; `docs/prompts/prompt-039-workforce-final-acceptance.md`

## Remaining Limitations

Payroll, salary, tax calculations, biometric devices, external HR systems, employee documents, advanced scheduling optimization, and frontend UI/integration are deliberately outside Prompt 039. The eight older gated backend suites remain skipped in the default command unless independently enabled as done in Prompt 038A. This is a test-runner convention, not missing Prompt 039 evidence.

## Final Assessment

**COMPLETE** for Prompt 039 against the fresh PostgreSQL runtime and the configured regression/build gates. Do not proceed to Prompt 040 as part of this prompt.