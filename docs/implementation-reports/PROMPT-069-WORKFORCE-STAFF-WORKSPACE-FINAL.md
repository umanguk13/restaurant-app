# Prompt 069 — Workforce & Staff Workspace Final Report

## Status: PARTIAL

The supported Staff workspace is now API-backed and the production-browser acceptance covered staff creation, editing, outlet assignment, outlet-scoped list refresh, an empty outlet, restricted-route denial, and logout cleanup. The workspace is not marked complete because the final PostgreSQL suite rerun could not authenticate to the local database, the browser-created row was not independently inspected with SQL, capability revocation was not exercised in the browser, and workforce scheduling/attendance/leave frontend flows remain absent.

## Initial audit and final classifications

The initial audit found backend Workforce APIs and runtime tests but no Angular Workforce feature, route, or shell navigation entry. Final classifications and contract evidence are in [workforce-staff-workspace-audit.md](../architecture/workforce-staff-workspace-audit.md).

| Feature | Final classification | Result |
|---|---|---|
| Staff list, search, supported filters, pagination, and detail | `API_INTEGRATED` | Uses typed Workforce APIs and renders canonical records. |
| Staff create, update, deactivate/reactivate | `API_INTEGRATED` | Existing API operations are wired; create and edit were exercised through the browser. New staff require an existing active organization User UUID. |
| Outlet-assignment read/add | `API_INTEGRATED` | Existing APIs are used and browser-created assignments were reloaded. Assignment edit/remove controls are not implemented. |
| Department/job-title lookups and filters | `API_INTEGRATED` | Catalog GET endpoints populate supported filters. Catalog management UI is absent. |
| Roles and permissions | `API_INTEGRATED` outside Workforce | Existing authorization and capability infrastructure remains authoritative. |
| Shift scheduling, attendance, availability, leave/calendar, performance, audit history | `MISSING` in Workforce UI | Backend contracts exist for several of these areas, but no Workforce frontend workflow was added. |
| User picker, assignment edit/remove, catalog management | `CONTRACT_LIMITED` / `MISSING` | No active-User search contract was verified; assignment mutation and catalog-management UI remain absent. |

## Implemented changes

- Added a typed API client and standalone Staff workspace under `client/src/app/features/workforce/`.
- Added server-backed staff list/search/filter/pagination, profile detail, create/edit, status actions, and outlet-assignment read/add.
- Added lazy Workforce routes and a shell navigation item gated by the existing `workforce-staff:READ` capability.
- Added context-change/logout clearing, stale-response invalidation, duplicate-mutation protection, loading/empty/error/forbidden states, and restaurant-capability loading before list/profile requests.
- Fixed the outlet-switch blank state: after shell context changes, the component now waits for restaurant-scoped capabilities before requesting staff rather than leaving the list idle.
- Added `disableConditionalCaching` to auth context/capability snapshot routes so conditional requests cannot leave authorization state stale.
- Updated Workforce and Leave PostgreSQL runtime assertions to require denial for forged tenant context.
- Added focused client tests for API mappings, scope refresh, stale results, and pending capability initialization.

## Existing contracts and authorization

The implementation reuses `GET/POST /api/v1/workforce/staff`, `GET/PATCH /staff/{id}`, existing status commands, `GET/POST /staff/{id}/outlets`, and department/job-title list endpoints. It does not introduce new business metrics, lifecycle transitions, identity, role, or capability systems.

The backend remains authoritative for organization/workspace/restaurant/outlet ownership, staff-to-user linkage, outlet assignments, and capability enforcement. Routes require existing restaurant-scoped capabilities; direct API calls remain protected independently of UI visibility.

## Runtime and browser evidence

### PostgreSQL and API

- The preceding PostgreSQL runtime pass in this task context reported **18 Workforce tests and 11 Leave tests passed** against the named disposable database.
- The final rerun was attempted with `DB_HOST=127.0.0.1`, `DB_NAME=restaurant_prompt069_workforce_20261015_7c4a19ef`: port `55438` returned `ECONNREFUSED`; port `5432` reached PostgreSQL but failed SCRAM authentication because the available test invocation had no password. The failed attempt reported **18 failed, 11 skipped** (the active runtime cases failed during setup); these are environment-blocked, not counted as product passes or product regressions.
- The running compiled API returned the browser-created profile with ID `2abc81a3-3012-4c26-aea0-1afbebe867a9`, employee number `EMP-000018`, display name `Browser Acceptance`, and two outlet assignments (`30bdcfa6-41eb-444f-82f5-11b867996719` and `db404aaa-e2cc-43f1-ae16-9e7c4ca6873a`). Outlet-filtered API listing returned one profile. This is persisted HTTP/API evidence, not independent SQL verification.
- A limited user’s direct `GET /api/v1/workforce/staff` request returned **HTTP 403**. Existing runtime tests cover forged organization/workspace context, tenant isolation, and missing capabilities; those scenarios were not independently repeated in the final browser pass.

### Authenticated production browser

- Built and served the production PWA with API mocks disabled for business operations and the compiled API.
- Signed in as an authorized synthetic manager, opened Workforce & Staff through shell navigation, created `EMP-000018`, edited its display name, added a second outlet assignment, and observed canonical reloaded data.
- After the context-refresh fix, selecting Workforce A2 triggered the outlet-filtered staff request and rendered the one matching profile. Workforce Kolkata Outlet rendered the explicit “No staff members match these filters” state.
- During acceptance with the API available, signing out returned the browser to `/login` and removed the prior profile text. A final cleanup sign-out after stopping the API also cleared local state and returned to `/login`, but the client displayed that the server could not confirm revocation. Signed in as a restricted user and opened `/workforce` directly: the browser redirected to `/forbidden`.
- Capability revocation and browser mutation denial were not exercised. Scheduling, attendance, and leave have no Workforce UI to accept.
- The temporary static proxy did not support the realtime WebSocket handshake (HTTP 403); this did not prevent the verified Workforce HTTP workflows.

## Tests and builds

| Validation | Result |
|---|---|
| Focused Workforce Angular tests | **7 passed** |
| Full Angular suite | **162 passed**, 0 failed |
| Full backend Jest suite | **244 passed, 179 skipped**, 0 failed; 78 suites passed and 24 suites skipped |
| Workforce + Leave PostgreSQL runtime suites, prior run | **29 passed**; final rerun blocked by database connection/authentication |
| Backend TypeScript build | Passed |
| Angular production/PWA build | Passed |
| `git diff --check` | Passed; Git emitted existing LF/CRLF normalization warnings |

The production build retains the existing initial-bundle warning (878.62 kB against a 500 kB warning budget) and four existing component-style budget warnings. No budget was changed.

## Changed files

- `client/src/app/app.routes.ts`
- `client/src/app/core/services/navigation.service.ts`
- `client/src/app/features/workforce/workforce-api.service.ts`
- `client/src/app/features/workforce/workforce-api.service.spec.ts`
- `client/src/app/features/workforce/workforce.component.ts`
- `client/src/app/features/workforce/workforce.component.html`
- `client/src/app/features/workforce/workforce.component.scss`
- `client/src/app/features/workforce/workforce.component.spec.ts`
- `server/src/modules/auth/presentation/routes.ts`
- `server/tests/integration/workforce.postgres.runtime.test.ts`
- `server/tests/integration/workforce-leave.postgres.runtime.test.ts`
- `docs/architecture/workforce-staff-workspace-audit.md`
- `docs/implementation-reports/PROMPT-069-WORKFORCE-STAFF-WORKSPACE-FINAL.md`

## Remaining limitations and cleanup

- No Workforce UI exists yet for shift scheduling, attendance, availability, leave/calendar, performance, department/job-title management, or audit history.
- Staff creation requires manually entering the existing active organization User UUID because no suitable user-picker/search contract was verified.
- Assignment edit/remove is supported by the backend contract but not exposed in the UI.
- Independent SQL inspection, production-browser capability revocation, and a credentialed final PostgreSQL rerun remain outstanding.
- The compiled API (port 3017) and static PWA server (port 3020) were stopped and verified no longer listening. The disposable PostgreSQL database was **not dropped**: cleanup could not be completed without a working database credential. The database `restaurant_prompt069_workforce_20261015_7c4a19ef` may remain and requires cleanup by an operator with valid PostgreSQL access.

Prompt 070 was not started.
