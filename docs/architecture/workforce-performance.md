# Workforce Performance Foundation

Prompt 041 adds numeric workforce performance analytics under `/api/v1/workforce/performance`.

## Attribution and sources

Order contribution means the order's nullable `operator_staff_id`. It is supplied at order creation, validated against the authenticated restaurant's active `staff_profiles`, and is never retroactively inferred from shifts. Orders without attribution remain unattributed. Existing `created_by` and `updated_by` user audit fields remain unchanged.

`SALES_VALUE` is calculated from completed orders and `grand_total`, which is the existing order source of truth. Payment attempts are not summed and refunds are not double-counted. Attendance comes from `attendance_records`; scheduled minutes come from `shift_assignments`; approved leave comes from `workforce_leave_requests`.

## Metric catalog

The controlled catalog contains `ORDERS_HANDLED`, `COMPLETED_ORDERS`, `CANCELLED_ORDERS`, `SALES_VALUE`, `AVERAGE_ORDER_VALUE`, `SCHEDULED_MINUTES`, `WORKED_MINUTES`, `OVERTIME_MINUTES`, `ATTENDANCE_DAYS`, `LATE_MINUTES`, `PUNCTUALITY_RATE`, `LEAVE_DAYS`, and `LEAVE_REQUESTS`.

KOT staff metrics, customer retention, and customer-count metrics are not supported because this repository does not provide reliable staff-level attribution for those facts.

## Formulas

- `PUNCTUALITY_RATE` = on-time eligible attendance records / eligible scheduled attendance records x 100.
- `AVERAGE_ORDER_VALUE` = attributed completed-order grand total / attributed completed orders.
- `WORKED_MINUTES` = sum of valid attendance `worked_minutes`.
- `OVERTIME_MINUTES` = sum of attendance `overtime_minutes`.
- `LEAVE_DAYS` = sum of approved request `duration_days`; rejected and cancelled requests are excluded.
- Higher-is-better achievement = actual / target x 100.
- Lower-is-better achievement = target / actual x 100, with zero actual treated as 100.
- Target-match achievement = 100 - absolute(actual - target) / target x 100, clamped at zero.
- A zero target returns 100 only when actual is zero; otherwise achievement is null.

## Periods, targets, and snapshots

Periods transition `DRAFT -> ACTIVE -> CLOSED`. Targets are restaurant-owned and may be scoped to restaurant, outlet, or staff when the metric supports that scope. Targets are nonnegative and active duplicates are rejected by a database unique index.

Snapshots contain the actual, optional target, achievement, calculation timestamp, and monotonically increasing calculation version. Recalculation invalidates the prior calculated snapshot and inserts a new version. Source data is never copied into a second operational truth.

## Security and limitations

All reads are constrained by the authenticated restaurant context. Staff and target references are checked against that restaurant. The performance capability families are `workforce-performance`, `workforce-performance-targets`, and `workforce-performance-periods`; they are seeded as permissions but not automatically granted.

The current implementation provides structured JSON export, not file storage. It does not implement payroll, salary, tax, biometric attendance, subjective rankings, KOT staff attribution, frontend UI, or integrations.
