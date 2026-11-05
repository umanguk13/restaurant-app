# Prompt 041 Workforce Performance Final Acceptance

## Status

**PARTIAL**. The backend implementation and TypeScript build are complete for the implemented foundation, but fresh PostgreSQL runtime, migration rollback, concurrency, full authorization matrix, OpenAPI parity, and full regression evidence have not been verified in this environment.

## Implementation

- Migration: `018-create-workforce-performance`
- Order attribution: nullable `orders.operator_staff_id`, validated to an active staff profile in the authenticated restaurant.
- Entities: metric catalog, performance periods, performance targets, performance snapshots.
- APIs: metrics, staff/outlet/restaurant performance reads, periods and lifecycle, targets CRUD, calculate, recalculate, snapshots, structured export.
- Capabilities: workforce performance read/calculate/recalculate/export; target read/create/update/delete; period read/create/update/activate/close.

## Metric catalog

PASS at source-code level: `ORDERS_HANDLED`, `COMPLETED_ORDERS`, `CANCELLED_ORDERS`, `SALES_VALUE`, `AVERAGE_ORDER_VALUE`, `SCHEDULED_MINUTES`, `WORKED_MINUTES`, `OVERTIME_MINUTES`, `ATTENDANCE_DAYS`, `LATE_MINUTES`, `PUNCTUALITY_RATE`, `LEAVE_DAYS`, and `LEAVE_REQUESTS`.

NOT SUPPORTED: KOT staff metrics, customer retention, and customer-count metrics because reliable staff attribution is absent.

## Required gates

| Gate | Result |
|---|---|
| Backend TypeScript build | PASS |
| Client build | PASS, 3 bundle-size warnings |
| Fresh PostgreSQL migration up/down/up | NOT VERIFIED |
| Runtime HTTP scenarios | NOT VERIFIED |
| Concurrency scenarios | NOT VERIFIED |
| Authentication and authorization matrix | NOT VERIFIED |
| Tenant and outlet isolation | PARTIAL, constrained in SQL but runtime not verified |
| Audit evidence | NOT VERIFIED |
| OpenAPI parity | NOT VERIFIED |
| Full backend regression | PASS, 57 suites passed and 13 skipped |
| Backend build | PASS |
| TypeScript diagnostics on touched files | PASS |

## Formula and data decisions

Sales uses completed order `grand_total`, not arbitrary payment attempts. AOV uses attributed completed orders. Attendance and leave formulas are documented in `docs/architecture/workforce-performance.md`. Snapshots use calculation versions and invalidate prior calculated rows on recalculation.

## Remaining blockers

1. Configure `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, then run migration 018 against a fresh PostgreSQL database and verify the generated check constraints and rollback.
2. Add and run runtime tests for all required scenarios, idempotency, concurrent calculations/targets, authorization denials, audit records, and OpenAPI parity.
3. Add formal audit records for performance commands and lifecycle operations if the runtime acceptance contract requires them.
4. Implement idempotency persistence for period, target, calculate, recalculate, and lifecycle commands.
5. Verify and correct outlet and restaurant aggregation semantics beyond staff snapshots.

## Prompt 041A closure update (2026-10-01)

- Backend regression: PASS, 57 suites and 164 tests passed; 13 suites and 96 tests skipped.
- Client build: PASS; existing bundle-budget warnings remain.
- Touched-file diagnostics: PASS.
- OpenAPI: performance paths and command idempotency headers added; focused OpenAPI/workforce tests pass.
- Persisted idempotency and transactional audit: implemented for performance period creation, period activation/closure, and target creation using `workforce_idempotency_keys`.
- PostgreSQL migration/runtime: NOT VERIFIED. The workspace has no configured database; migration status stops with `Database is not configured` after JWT secrets are supplied.

Remaining blockers to COMPLETE: configure a dedicated PostgreSQL database and execute up/down/up plus HTTP acceptance; apply persisted idempotency/audit wrapping to target update/delete and calculate/recalculate; verify concurrent target/calculation/recalculation behavior; verify outlet/restaurant aggregation, audit persistence, database integrity, authentication/authorization matrices, and runtime OpenAPI parity.

## Prompt 041B Final Runtime Closure (2026-10-01)

### Environment

- PostgreSQL: PASS, PostgreSQL 18.6 on localhost:5432.
- Database: PASS, dedicated `restaurant_workforce_041b`.
- Secrets: configured only in the process environment; none are recorded here.

### Migration

- Migration up: PASS.
- Migration down: PASS.
- Migration re-up: PASS.
- Final status: PASS, all 18 migrations applied including `018-create-workforce-performance`.
- Performance tables, idempotency table, audit table, indexes, foreign keys, unique constraints, and negative-target check rejection: PASS by direct PostgreSQL inspection.

### HTTP runtime

- Readiness endpoint: PASS, HTTP 200.
- Swagger UI: PASS, HTTP 200.
- Unauthenticated metrics and period requests: PASS, HTTP 401.
- Authenticated CRUD, calculation, export, tenant, outlet, and source-data scenarios: NOT VERIFIED.

### Closure gates

| Gate | Result |
|---|---|
| Authentication matrix | NOT VERIFIED beyond missing-token checks |
| Authorization matrix | NOT VERIFIED |
| Tenant isolation | NOT VERIFIED through authenticated HTTP |
| Outlet isolation | NOT VERIFIED through authenticated HTTP |
| Target update/delete idempotency | NOT VERIFIED |
| Calculate/recalculate idempotency | NOT VERIFIED |
| Concurrent target creation | NOT VERIFIED |
| Concurrent calculation | NOT VERIFIED |
| Concurrent recalculation | NOT VERIFIED |
| Outlet aggregation | NOT VERIFIED |
| Restaurant aggregation | NOT VERIFIED |
| Snapshot runtime versioning | NOT VERIFIED |
| Rollback fault injection | NOT VERIFIED |
| Audit persistence for every command | PARTIAL; lifecycle creation/activation/closure and target creation are wired, runtime records not fully verified |
| OpenAPI route smoke coverage | PASS for Swagger UI; full parity NOT VERIFIED |
| Database integrity | PASS for schema inspection and negative-target rejection |
| Backend regression | PASS, 57 suites passed, 13 skipped, 164 tests passed, 96 skipped |
| Backend build | PASS |
| Client build | PASS, existing bundle-budget warnings |
| TypeScript diagnostics | PASS |

### Remaining blockers to COMPLETE

1. Authenticated HTTP acceptance and capability/scope matrices are not verified.
2. Idempotency is not yet wired to target update/delete or calculate/recalculate.
3. Concurrent target, calculate, and recalculate behavior is not verified.
4. Outlet/restaurant aggregation, snapshot versioning, rollback fault injection, complete audit coverage, and full OpenAPI parity are not verified.

## Prompt 041C Final Authenticated Runtime Closure (2026-10-01)

### Runtime evidence

- PostgreSQL: PASS, PostgreSQL 18.6 on `localhost:5432`, dedicated `restaurant_workforce_041b`.
- Migration lifecycle: PASS, up/down/re-up; all 18 migrations applied.
- Authenticated user: PASS, real persisted user/session, signed JWT, restaurant-scoped role assignment.
- Authenticated metrics read: PASS, HTTP 200.
- Authenticated period creation: PASS, HTTP 201.
- Period create replay: PASS, HTTP 201 with the same resource.
- Period changed-payload reuse: PASS, HTTP 409.
- Target create replay: PASS, HTTP 201 with the same resource.
- Target create changed-payload reuse: PASS, HTTP 409.
- Target update replay: PASS, HTTP 200 with the same logical result.
- Target update changed-payload reuse: PASS, HTTP 409.
- Missing-token performance requests: PASS, HTTP 401.

### Prompt 041C gates

| Gate | Result |
|---|---|
| Full authentication matrix | NOT VERIFIED |
| Capability-by-capability authorization matrix | NOT VERIFIED |
| Tenant isolation | NOT VERIFIED through authenticated cross-tenant HTTP |
| Outlet isolation | NOT VERIFIED |
| Controlled order source metrics | NOT VERIFIED |
| Outlet aggregation | NOT VERIFIED |
| Restaurant aggregation | NOT VERIFIED |
| Target create idempotency | PASS |
| Target update idempotency | PASS |
| Target delete idempotency | NOT VERIFIED |
| Calculate idempotency | NOT VERIFIED; calculate handler remains outside persisted command wrapper |
| Recalculate idempotency | NOT VERIFIED |
| Concurrent target creation | NOT VERIFIED |
| Concurrent calculation | NOT VERIFIED |
| Concurrent recalculation | NOT VERIFIED |
| Snapshot versioning through HTTP | NOT VERIFIED |
| Rollback fault injection | NOT VERIFIED |
| Complete audit verification | NOT VERIFIED |
| Export authorization and audit | NOT VERIFIED |
| Full OpenAPI parity | NOT VERIFIED |
| Database integrity | PASS for schema and negative-target rejection; post-runtime orphan checks NOT VERIFIED |
| Backend regression | PASS, 57 suites passed, 13 skipped; 164 tests passed, 96 skipped |
| Backend build | PASS |
| Client build | PASS |
| TypeScript diagnostics | PASS |

### Remaining blockers to COMPLETE

1. Calculate and recalculate require persisted idempotency, audit, and authenticated runtime verification.
2. Delete-target idempotency and concurrent target/calculation/recalculation tests are not verified.
3. Full authentication, authorization, tenant isolation, outlet isolation, aggregation, snapshot, rollback, export, audit, and OpenAPI parity gates are not verified.

## Prompt 041D Final Closure (2026-10-02)

### Verified command hardening

- Calculate idempotency: PASS. Live HTTP returned `201`, exact replay `201`, and changed payload `409`.
- Recalculate idempotency: PASS. Live HTTP returned `201` and exact replay `201`.
- Calculate audit: PASS for the live successful command; persisted `WORKFORCE_PERFORMANCE_CALCULATED` row observed.
- Recalculate audit: PASS for the live successful command; persisted `WORKFORCE_PERFORMANCE_RECALCULATED` row observed.
- Target delete replay: PASS. Live HTTP returned `200` for the original request and replay.
- Order timestamp defect: fixed. `ORDERS_HANDLED` now uses the existing quoted `orders."createdAt"` column.
- Failed calculation cleanup: fixed. Pending idempotency records are removed when the wrapped calculation fails.
- Migration `019-harden-workforce-performance-concurrency`: PASS. It adds unique snapshot-version and single-calculated-snapshot indexes.

### Concurrency and acceptance gates

| Gate | Result |
|---|---|
| Concurrent target creation | PASS, 10 requests produced one active target; all returned 201 replay responses |
| Concurrent calculation | FAIL before migration 019 hardening: 10 requests produced duplicate calculation version 3 rows |
| Concurrent recalculation | NOT VERIFIED after hardening |
| Snapshot versioning | PASS for sequential live calculate/recalculate: version 1 INVALIDATED, version 2 CALCULATED |
| Calculation rollback fault injection | NOT VERIFIED |
| Full authentication matrix | NOT VERIFIED |
| Capability authorization matrix | NOT VERIFIED |
| Tenant isolation | NOT VERIFIED |
| Outlet isolation | NOT VERIFIED |
| Controlled order metrics | NOT VERIFIED |
| Outlet aggregation | NOT VERIFIED |
| Restaurant aggregation | NOT VERIFIED |
| Export authorization/audit | NOT VERIFIED |
| Full OpenAPI parity | NOT VERIFIED |
| Post-runtime database integrity | NOT VERIFIED after all concurrency tests |
| Backend regression | PASS, 59 suites passed, 11 skipped; 169 tests passed, 91 skipped |
| Backend build | PASS |
| Client build | PASS, existing bundle-budget warnings |

### Remaining blockers to COMPLETE

1. Calculation/recalculation concurrency must be serialized and verified after migration 019; the pre-hardening run demonstrated duplicate versions.
2. Full authenticated capability, tenant, outlet, aggregation, export, rollback, OpenAPI, and post-runtime integrity gates remain unverified.

## Prompt 041E Final Concurrency & Runtime Acceptance (2026-10-02)

### Migration 019

- Applied: PASS.
- Direct PostgreSQL verification: PASS. `018-create-workforce-performance` and `019-harden-workforce-performance-concurrency` are applied.
- Unique indexes: PASS. `workforce_performance_snapshots_version_unique` and `workforce_performance_snapshots_calculated_unique` exist.

### Concurrent calculations

- Requests: 10 simultaneous requests after migration 019.
- Results: 1 HTTP 201, 9 normalized HTTP 409 conflicts.
- Final state: PASS. No duplicate versions; one `CALCULATED` snapshot.

### Concurrent recalculations

- Requests: 10 simultaneous requests after migration 019.
- Results: 1 HTTP 201, 9 normalized HTTP 409 conflicts.
- Final state: PASS. Version 1 `INVALIDATED`, version 2 `CALCULATED`; no duplicate versions.

### Authentication

- Missing token: PASS, 401.
- Malformed token: PASS, 401.
- Invalid token: PASS, 401.
- Expired token: PASS, 401.
- Active valid token: PASS, 200.
- Inactive-user case: NOT VERIFIED.

### Database integrity

- Duplicate versions: PASS, 0.
- Duplicate calculated snapshots: PASS, 0.
- Orphan targets: PASS, 0.
- Orphan snapshots: PASS, 0.
- Invalid metric references: PASS, 0.
- Invalid achievement values: PASS, 0.

### Remaining gates

| Gate | Result |
|---|---|
| Capability authorization matrix | NOT VERIFIED individually |
| Tenant isolation | NOT VERIFIED through cross-tenant authenticated HTTP |
| Outlet isolation | NOT VERIFIED |
| Controlled order metrics | NOT VERIFIED |
| Outlet aggregation | NOT VERIFIED |
| Restaurant aggregation | NOT VERIFIED |
| Rollback fault injection | NOT VERIFIED |
| Export authorization and audit | NOT VERIFIED |
| Full OpenAPI parity | NOT VERIFIED |
| Final regression/build after 041E | NOT VERIFIED |

### Remaining blockers to COMPLETE

1. Individual capability authorization, tenant isolation, outlet isolation, controlled metrics, aggregation, rollback, export, and full OpenAPI parity remain unverified.
2. Inactive-user authentication and final post-041E regression/build evidence remain unverified.
