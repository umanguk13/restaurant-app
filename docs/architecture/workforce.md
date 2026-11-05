# Workforce Architecture

## Boundary and Ownership

Workforce is an operational restaurant module, not a second identity or authorization system. `StaffProfile` links an existing active `User` to one restaurant in an organization/workspace. Employee numbers are generated per restaurant by a transactional PostgreSQL counter, formatted `EMP-000001`. A staff job title or department never grants a User role or permission.

`StaffOutletAssignment` links staff to an active outlet of the same restaurant with effective dates and one active primary outlet. An active assignment is required for scheduling and check-in. A primary assignment cannot be changed or removed through the secondary-assignment endpoints; staff profiles keep their primary outlet consistent. Staff lists omit phone, email, joining date, and notes; detail remains protected by staff read capability.

`StaffDepartment` and `StaffJobTitle` are restaurant-owned code/name catalogs with active/inactive status. Delete endpoints deactivate entries, preserving historical references. Staff employment types are FULL_TIME, PART_TIME, CONTRACT, TEMPORARY, INTERN and CASUAL; statuses are ACTIVE, INACTIVE, SUSPENDED and TERMINATED. Terminated staff cannot be reactivated by the status command.

## Shifts and Availability

`ShiftDefinition` is a restaurant-wide or outlet-specific time template with optional midnight crossing, break, grace and overtime thresholds. `ShiftAssignment` stores calculated start/end instants as a historical snapshot; editing a template cannot rewrite an assignment. Shift wall-clock times are converted using the existing outlet timezone and PostgreSQL `AT TIME ZONE` into UTC timestamps. A PostgreSQL exclusion constraint prohibits overlapping active assignments for a staff member even during concurrent creation. CANCELLED and NO_SHOW assignments do not block rescheduling. SCHEDULED can be confirmed, cancelled or marked no-show; a check-in moves its assignment to IN_PROGRESS and checkout to COMPLETED.

`StaffAvailability` stores day-of-week availability and effective date ranges. It is a scheduling information foundation, not an automatic assignment veto or an advanced scheduling engine.

## Attendance and Breaks

An attendance check-in requires active staff assigned to the outlet. It records the outlet-local attendance date, UTC check-in time, optional shift snapshot, late minutes and the source (MANUAL, STAFF, ADMIN or IMPORT). STAFF-sourced commands are restricted to the linked User; managers with the existing capabilities may perform ADMIN-sourced commands. One open attendance per staff member is enforced by a partial unique index.

An administrator can record ABSENT, HALF_DAY, ON_LEAVE or OFF_DAY for an assigned staff member on a date without inventing a check-in timestamp. A non-clock status cannot be checked out or given breaks, and conflicts with a clock record on the same outlet/date. Partial unique indexes distinguish non-clock statuses from truly open clock attendance.

Break start/end use MEAL, REST or OTHER, enforce no overlapping or multiple open breaks, and retain their UTC timestamps and duration. Checkout rejects an open break and calculates worked minutes (elapsed minus closed breaks), early leave, and overtime beyond scheduled minutes and the snapshotted overtime threshold. Calculations reject negative durations. Closed attendance can only be changed via the CORRECT capability: a separate correction record persists actor, reason, before/after state and timestamp, and centralized audit records the same before/after values.

## API and Security

All operations are authenticated under `/api/v1/workforce`. Route families cover `/staff`, `/staff/{id}/outlets`, `/departments`, `/job-titles`, `/shifts`, `/shift-assignments`, `/attendance` (including `/attendance/status`), `/attendance/{id}/breaks`, `/attendance/{id}/correction`, and `/staff/{id}/availability`. List endpoints use bounded pagination (maximum page size 100) where applicable. OpenAPI describes all methods and schemas.

Workforce capabilities are registered in the existing permission catalog under `workforce-staff`, `workforce-outlet-assignments`, `workforce-departments`, `workforce-job-titles`, `workforce-shifts`, `workforce-shift-assignments`, `workforce-attendance`, and `workforce-availability`. They are **not** automatically granted. Staff, catalogs and scheduling require restaurant capability; attendance can use the existing outlet capability when an outlet is selected. The existing authentication and authorization middleware resolves scope; application queries additionally enforce restaurant/outlet lineage and source-specific self-service ownership. Denials use the centralized authorization audit.

Check-in, check-out, break start/end and shift-assignment creation require `Idempotency-Key`; SHA-256 payload hashes, resource links and original response snapshots are written in the same transaction as state and successful audit. Same-key/same-payload replays the original response even after later mutations; changed payload conflicts. Staff creation, numbering, primary outlet assignment and audit also share a transaction. Test-only rollback injection is gated by `NODE_ENV=test` and `WORKFORCE_RUNTIME=1`.

## Schema and Non-Goals

Migration `016-create-workforce` creates the staff, catalog, shift, attendance, break, correction, availability, employee-number counter and idempotency tables and their foreign keys/unique/partial indexes. Schema management uses the migration runner, never `sequelize.sync()`.

Payroll, salary processing, statutory tax calculation, wage rates, biometric devices, external HR systems, employee document storage, frontend UI and frontend/backend integration are intentionally outside Prompt 039.