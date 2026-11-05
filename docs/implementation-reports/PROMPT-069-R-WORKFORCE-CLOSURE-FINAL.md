# Prompt 069-R — Workforce Closure Final Report

## Status: PARTIAL

The supported Staff and outlet-assignment workflows are API-backed and were verified against a fresh disposable PostgreSQL database and through the production Angular/PWA artifact with the compiled API. Authorization revocation, direct API denial, stale-response handling, and logout cleanup were also verified. This is not `COMPLETE`: scheduling, attendance, availability, leave/calendar, performance, catalog-management, and Workforce audit-history frontend workflows are still absent even though several of those areas have backend contracts.

## Previous gaps and final classification

| Feature | Final classification | Evidence / remaining limitation |
|---|---|---|
| Staff list, search, supported filters, pagination, and details | `API_INTEGRATED` | Uses canonical backend list and profile responses with server-side query filters and pagination. |
| Staff create, update, deactivate/reactivate | `API_INTEGRATED` | Existing restaurant-scoped Workforce APIs and capabilities are used. Browser creation returned `201`, followed by canonical profile reload. |
| Outlet assignment list/add/edit/remove | `API_INTEGRATED` | Uses existing `GET/POST/PATCH/DELETE /workforce/staff/:id/outlets` APIs and their existing READ/CREATE/UPDATE/DELETE capabilities. Updates are supported for end dates and status; deletes soft-deactivate. Primary reassignment/removal remains rejected by backend rules. |
| Existing active-user selection | `API_INTEGRATED` with capability-gated fallback | `GET /users` supports active-user pagination and requires organization-scoped `users:READ`. The UI filters to the selected organization and `ACTIVE` status when authorized. The contract has no general search and the UI retains validated UUID entry if lookup is not authorized or unavailable. |
| Department/job-title lookup and staff filters | `API_INTEGRATED` | Uses the existing restaurant-owned GET endpoints. |
| Department/job-title catalog management | `MISSING` in UI | Backend create/update/deactivate endpoints exist, but the Workforce frontend does not manage these catalogs. |
| Shift definitions and scheduling | `MISSING` in UI | Backend APIs and schedule lifecycle/overlap rules exist, but no Workforce scheduling workflow was implemented or browser-accepted. |
| Attendance, breaks, and corrections | `MISSING` in UI | Backend lifecycle and idempotency contracts exist; no Workforce attendance workflow is implemented. |
| Availability | `MISSING` in UI | Backend contract exists; no frontend workflow is implemented. |
| Leave, balances, policies, holidays, workday rules, and calendar | `MISSING` in UI | Backend endpoints and runtime tests exist; no Workforce leave/calendar frontend workflow is implemented. |
| Performance and audit history | `MISSING` in UI | Existing backend surfaces are not integrated into a Workforce frontend workflow. |
| Roles and permissions | `API_INTEGRATED` outside Workforce | Existing Users/Roles and Authorization services remain authoritative. No replacement identity or permission system was introduced. |

The audit and classifications are maintained in [workforce-staff-workspace-audit.md](../architecture/workforce-staff-workspace-audit.md).

## Implementation and source changes

- Added typed client operations for assignment update/removal and active organization-user listing in `client/src/app/features/workforce/workforce-api.service.ts`.
- Added assignment end-date update, secondary-assignment deactivation/removal, canonical reload, per-assignment duplicate-operation protection, and capability-gated active-user selection with the existing manual UUID fallback in `client/src/app/features/workforce/workforce.component.ts` and `workforce.component.html`.
- Fixed revocation behavior in `workforce.component.ts`: if a refreshed restaurant capability set no longer grants staff READ/CREATE/UPDATE for the current route, the workspace clears sensitive records and shows a forbidden state rather than leaving a loading spinner.
- Added focused API/component tests for assignment endpoints, authorization-safe primary handling, canonical reload, and access revocation in `workforce-api.service.spec.ts` and `workforce.component.spec.ts`.
- Extended `server/tests/integration/workforce.postgres.runtime.test.ts` to exercise secondary outlet assignment updates/removal, persistence, invalid date range rejection, primary protection, cross-tenant denial, and missing-capability denial.
- Updated this report and the architecture audit. No business-domain permissions were granted in source or outside the disposable test database.

## APIs and capabilities reused

- Staff: existing `/api/v1/workforce/staff` list/create/detail/update/status operations.
- Outlet assignments: existing `/api/v1/workforce/staff/:id/outlets` GET/POST/PATCH/DELETE operations.
- User selection: existing `/api/v1/users` active-user page; organization scope is derived from authenticated context, not a caller-supplied organization.
- Catalog lookups: existing `/api/v1/workforce/departments` and `/api/v1/workforce/job-titles`.
- Authorization/context: existing restaurant-scoped `workforce-staff` capabilities, separate `workforce-outlet-assignments` capabilities, organization-scoped `users:READ`, `CapabilityService`, application-context refresh, and server-side tenant ownership checks.

The backend remains authoritative for restaurant/outlet ownership, linked-user organization, primary-assignment protections, date validation, and capability checks. No unsupported lifecycle or accounting rules were added.

## PostgreSQL runtime and persistence evidence

- Credential source: the repository's approved root `.env`, loaded without printing credentials. The local PostgreSQL service at `localhost:5432` accepted the configured credentials. Docker Desktop was unavailable and was not used.
- Fresh runtime database: `restaurant_prompt069r_workforce_20261015_f913570f`, uniquely named and labeled with a Prompt 069-R disposable-runtime database comment.
- Migrations: all **33** current migrations applied, from `001-create-tenancy` through `033-add-completed-order-void`.
- Workforce runtime: **19 passed, 0 failed, 0 skipped**.
- Leave runtime: **11 passed, 0 failed, 0 skipped**.
- The runtime suite verified staff and tenant boundaries, scheduling/attendance/leave contracts, lifecycle/idempotency/rollback cases, and the added outlet-assignment cases. Assignment update and delete were followed by HTTP canonical reload and direct PostgreSQL record inspection.
- Browser-created staff record: profile `faac2d0a-47ea-40c2-83fb-dbcefec9ecd2`, employee number `EMP-000018`, `ACTIVE`, restaurant `952282db-07d1-40c4-871c-bda9d03466d3`. SQL inspection found its primary outlet assignment still `ACTIVE` and primary, plus the edited secondary assignment persisted with its end date and `INACTIVE` status.
- The manager's eight `workforce-staff` and `workforce-outlet-assignments` grants were removed from only the synthetic manager role during revocation acceptance. A final SQL check confirmed zero of those grants remained before cleanup.

Runtime setup note: an initial attempt inherited a non-test `NODE_ENV` from the local environment, disabling the suites' test-only forced-failure injection and causing four rollback assertions to fail. The next clean run explicitly set `NODE_ENV=test`; one test assertion then exposed its assumption that the first returned assignment was primary after adding secondary-assignment coverage. The assertion was corrected to select the primary by `isPrimary`. The final clean-database run passed all 30 applicable Workforce and Leave runtime tests.

## Authenticated production-browser acceptance

The latest production Angular/PWA build was served with the compiled backend and disposable PostgreSQL database. API mocks were explicitly disabled. Synthetic user credentials and tokens are not included here.

| Scenario | Actual evidence |
|---|---|
| Authorized manager login/context | `POST /api/v1/auth/login` returned `200`; shell context options and restaurant capabilities returned `200`. Selected the authorized restaurant/outlet and opened Workforce from shell navigation. |
| Staff listing/detail | `GET /api/v1/workforce/staff?page=1&pageSize=20` returned `200`; staff rows loaded. Profile detail and outlet assignments reloaded with `200`. |
| Staff creation | UI `POST /api/v1/workforce/staff` returned `201`; canonical profile detail returned `200` and rendered `EMP-000018`. |
| Assignment add/edit/remove | UI `POST` returned `201`; `PATCH` for the secondary-assignment end date returned `200`; `DELETE` returned `200` and canonical GET reloaded the assignment as `INACTIVE`. The primary assignment remained `ACTIVE`. |
| Restricted route and API | Restricted-user login returned `200`; direct `/workforce` navigation reached `/forbidden`. A browser-origin direct staff-create request returned `403 FORBIDDEN`. |
| Capability revocation | Removed the synthetic manager role's eight staff/assignment grants in the disposable database. Changing outlet triggered fresh `GET /auth/capabilities` responses (`200`); the Workforce navigation link disappeared and the open workspace cleared data and displayed “You do not have permission to read staff.” It did not remain in a loading state. A direct browser-origin staff-create request after revocation returned `403 FORBIDDEN`. |
| Context switch with delayed response | Delayed the prior outlet's filtered staff response while switching from `Workforce Outlet A` to `Workforce Outlet A2`. Both HTTP list responses returned `200`; the final A2 view showed the empty state and did not display the prior outlet's matching profile. |
| Logout | Logout returned the browser to `/login`; the Workforce profile was no longer rendered. |
| User picker | The synthetic manager had no `users:READ`, so the UI correctly retained the existing User UUID input and the browser creation relied on the backend-validated active user link. |

Scheduling, attendance, and leave could not be exercised through the Workforce UI because those screens do not exist. The separate PostgreSQL runtime suites validate their backend contracts; this is not browser acceptance for those workflows.

## Tests, builds, warnings

| Validation | Result |
|---|---|
| Focused Workforce Angular tests | **10 passed**, 0 failed |
| Full Angular suite | **165 passed**, 0 failed |
| Full backend Jest suite | **244 passed**, 0 failed, **180 skipped** across 78 passed suites and 24 skipped suites |
| Workforce PostgreSQL runtime | **19 passed**, 0 failed, 0 skipped |
| Leave PostgreSQL runtime | **11 passed**, 0 failed, 0 skipped |
| Backend TypeScript build | Passed |
| Angular production/PWA build | Passed |
| Workspace diagnostics for touched TypeScript files | No errors reported |
| `git diff --check` | Passed; Git printed existing LF/CRLF normalization warnings for unrelated tracked frontend files. |

The production build retained the existing initial-bundle warning: **878.62 kB** versus the **500 kB** warning budget and below the **1 MB** error budget. Four existing component-style budget warnings remain. No assertions or budgets were weakened or raised.

## Cleanup and remaining work

- The earlier exact database `restaurant_prompt069_workforce_20261015_7c4a19ef` was verified as the previous synthetic runtime database (33 migrations, the reported `EMP-000018` browser profile and two outlet assignments, and zero active sessions), then dropped and verified absent.
- The Prompt 069-R database was verified by its ownership comment, all 33 migrations, and browser-created profile, with **zero active sessions**, then only that exact disposable database was dropped and verified absent. No Prompt 069-named databases remain.
- Temporary compiled API and static PWA servers were stopped; ports 3400, 4201, and 4202 were verified not listening.
- Remaining work for `COMPLETE`: implement and verify the missing scheduling, attendance, availability, leave/calendar, performance, catalog-management, and Workforce audit-history frontend workflows where their current contracts permit safe integration. The existing identity lookup also has no search contract and is capped to the first 100 active users per request; current UUID fallback remains intentional.

No Prompt 070 work was started.
