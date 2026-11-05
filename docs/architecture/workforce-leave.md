# Workforce Leave and Scheduling Architecture

## Scope and Ownership

Prompt 040 extends the existing Workforce module; it does not create another User or StaffProfile. LeaveType, LeavePolicy, LeaveBalance, LeaveRequest, Holiday and WorkdayRule belong to an authenticated restaurant. LeaveType and Holiday also store the organization/workspace lineage; Holiday and WorkdayRule can target one valid outlet or apply restaurant-wide. The operational StaffProfile to User link and existing Role/Permission authorization remain unchanged. Job titles never grant capabilities.

Migration `017-create-workforce-leave` adds six tables and links an approved full-day leave request to non-clock ON_LEAVE attendance. It extends ShiftAssignment with an override actor, reason and original conflict snapshot. UUID foreign keys, PostgreSQL NUMERIC(12,4) balances, unique/partial indexes and GiST exclusions are managed only by the migration runner; `sequelize.sync()` is not used.

## Leave Types and Policies

Restaurants configure leave codes and whether a type is paid, requires approval/reason, allows half days or hourly time, and limits consecutive days. `isPaid` is an operational flag, not a payroll computation. Effective-dated active policies define annual allocation, carry-forward rules, permitted negative balance, notice and duration limits. PostgreSQL excludes overlapping active policy periods for a leave type; updates do not recalculate historical approved requests.

## Balances and Lifecycle

LeaveBalance is unique per staff/type/year. PostgreSQL derives `availableDays = allocatedDays + carriedForwardDays - usedDays - pendingDays`; all amounts are NUMERIC, not JavaScript floating-point sums. A balance row is locked for submit/approve/reject/cancel, so concurrent reservations cannot lose updates. A negative available amount is rejected unless an effective policy explicitly allows it. Balance allocation/carry-forward changes cannot silently alter pending or used amounts.

LeaveRequest follows `DRAFT -> PENDING -> APPROVED`, `PENDING -> REJECTED/CANCELLED`, and `APPROVED -> CANCELLED`. Submit reserves pending days, approval moves that reservation to used, rejection/cancellation releases pending, and approved cancellation restores used. REJECTED is terminal. Every command writes request, balance, successful audit and SHA-256 idempotency result in one transaction. Same-key/same-payload replays the original result; changed payload conflicts. Full-day active requests are protected by PostgreSQL exclusion; application checks partial-day overlaps after acquiring the balance lock.

Half-day leave needs a specific four-hour time window and consumes 0.5000 days. Hourly leave consumes a PostgreSQL-rounded fraction of an eight-hour day (1–480 minutes, NUMERIC(12,4)); partial-day windows may share a date only when they do not overlap. Date ranges cannot cross a balance year. Active policy, staff/outlet assignment, reason, notice, type flags, consecutive days and balance are validated before reservation and again during approval.

## Holidays, Workdays and Scheduling

An active holiday can be restaurant-wide or outlet-specific; a partial unique index prevents duplicate active dates at the same scope. An outlet-specific active WorkdayRule overrides a restaurant-wide rule for the same weekday. Default shifts must be active and belong to the restaurant and applicable outlet.

Ordinary ShiftAssignment creation checks active staff/outlet/shift, PostgreSQL overlap, approved leave, holidays, effective StaffAvailability and workday rules. Overnight shifts check both covered outlet-local dates. Conflicts return normalized `WORKFORCE_SCHEDULE_CONFLICT` details with reason, date and source IDs. Inactive staff, absent outlet assignment or overlapping active shifts cannot be bypassed. The separate `/api/v1/workforce/shift-assignments/override` command requires `workforce-schedule.OVERRIDE`, an explicit reason, immutable original conflicts and successful centralized audit.

## Attendance and Calendar

Approved full-day leave creates linked ON_LEAVE attendance with null check-in/check-out timestamps; cancellation removes that derived record transactionally. Approved full-day leave rejects check-in with `APPROVED_LEAVE` and records a centralized denial audit after the attendance transaction rolls back. Half-day check-in is allowed outside its approved window; hourly/half-day approved time intersecting an actual attendance interval is calculated in the existing outlet timezone, recorded separately as `approvedLeaveMinutes`, and deducted from worked minutes without being called a break. Corrections recalculate this value. Holidays do not create attendance.

`GET /api/v1/workforce/calendar` combines read-only SHIFT, LEAVE, HOLIDAY, AVAILABILITY and ATTENDANCE source records. It requires a date range of at most 31 days, rejects foreign staff/outlets, caps each source query and returns bounded pagination. Events include source ID, type, start/end, staff/outlet and status; no duplicate calendar table is stored.

## API, Security and Audit

APIs under `/api/v1/workforce` manage `/leave-types`, `/leave-policies`, `/leave-balances`, `/leave-requests` with submit/approve/reject/cancel, `/holidays`, `/workday-rules`, `/calendar` and `/shift-assignments/override`. List endpoints cap page size at 100. Creation and balance/state mutations require Idempotency-Key; GET never does.

Existing authentication and centralized authorization guard each route. Permission families are `workforce-leave-types`, `workforce-leave-policies`, `workforce-leave-balances`, `workforce-leave-requests`, `workforce-holidays`, `workforce-workday-rules`, `workforce-schedule` and `workforce-calendar`, seeded but never auto-assigned. All queries bind the authenticated restaurant; outlet and staff references are verified before use. Successful operations and capability denials use the central audit service. Test-only rollback injection requires `NODE_ENV=test` and `WORKFORCE_LEAVE_RUNTIME=1`.

## Non-Goals

Payroll, wages, salary, tax, biometrics, external HR systems, delivery partners, messaging providers, WebSockets, RabbitMQ, Redis, frontend UI and advanced AI scheduling are outside Prompt 040.