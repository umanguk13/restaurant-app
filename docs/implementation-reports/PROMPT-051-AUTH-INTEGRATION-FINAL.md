# Prompt 051 — Angular Authentication Integration

The original Prompt 051 assessment and R1/R2 results below are retained as
historical checkpoints. Current R3 disposition appears at the end of this
report.

## Current status: COMPLETE — contract-limited acceptance

Prompt 051-R runtime acceptance is complete under the current product
contract. The API has no outlet-scoped DELETE operation; this is a contract
limitation, not a security failure. Prompt 052 is ready to begin. Earlier
statuses below are historical; the R3 closure supersedes them.

## Backend contract inspected

Inspected the Express auth routes/controllers/use cases, JWT/session handling,
request context and authorization middleware, generated OpenAPI paths, error
middleware, response helpers, tenancy endpoints, and realtime gateway. The
verified endpoints are login, refresh, logout, current user, and password
change. Their request/response envelopes and token rotation behavior are
documented in [the frontend/backend API contract](docs/architecture/frontend-backend-api-contract.md).
Also aligned the public online-ordering OpenAPI operations with the existing
unauthenticated Express routes by marking those four operations `security: []`.

## Delivered foundation

- **Environment/API configuration:** typed frontend-safe development/test/
  staging/production configuration, runtime production API URL, HTTPS
  enforcement, mock flag defaulting to false, and centralized `/api/v1` base.
- **Authentication/login:** backend-shaped login and current-user calls,
  normalized backend identity, centralized state, protected and guest guards.
- **Token/session handling:** access token in memory; rotating refresh token in
  tab-scoped `sessionStorage` because this backend does not provide an HttpOnly
  refresh cookie. No localStorage token/user persistence.
- **Refresh/logout:** single-flight refresh; stale-token 401 reuse; one retry
  maximum; refresh failure clears state; logout revokes server session when
  possible but always clears local state.
- **Capability UX:** capability guard and service fail closed. The backend
  `/auth/me` response does not include role/capability data and no safe
  capability-list API was found in the inspected contract. No permissions are
  fabricated and Angular is never treated as an authorization boundary.
- **Tenant context:** organization from authenticated `/auth/me`; selectable
  workspace/restaurant/outlet values are restricted to backend-provided lists
  and the parent hierarchy. Errors are surfaced, not replaced with mock data.
- **Headers/errors:** correlation IDs, protected API bearer/context headers,
  known-public endpoint exclusions, normalized API errors, request diagnostics,
  and local request-state primitive. Caller-supplied context headers are
  replaced by selected context.
- **PWA:** the service worker caches static assets only; the broad authenticated
  API cache was removed.
- **Realtime:** existing frontend service uses the backend's
  `restaurant-realtime.v1` and `bearer.<token>` WebSocket subprotocol; no
  business event integration was added.
- **Profile:** displays actual authenticated-user data read from `/auth/me`.
  Editing is explicitly unavailable because the backend has no profile-update
  route; password change remains the supported auth operation.
- **Scope:** no POS, order, kitchen, inventory, procurement, payment, CRM,
  workforce, expense, feedback, stored-value, or domain realtime API was wired.

Detailed flow: [Angular authentication flow](docs/architecture/angular-authentication-flow.md).

## Historical verification (original Prompt 051 assessment)

| Check | Result |
| --- | --- |
| Angular unit tests | 20 passed (auth service, auth/interceptor, 10 concurrent 401s, refresh/logout failure, guards, context, errors, and existing realtime tests) |
| Angular client build | Passed; see warnings below |
| Backend tests | Passed: 73 suites and 202 tests; 18 suites and 104 tests were skipped by existing runtime gates |
| Backend TypeScript build | Passed |
| Live backend login/me/refresh/logout/browser acceptance | Passed on the dedicated healthy Prompt 050 stack using its synthetic runtime fixture user; refresh was exercised by reloading the authenticated tab |
| Runtime tenant-isolation/forged-context test | Not run end-to-end; unit test verifies Angular overwrites caller-supplied context, not backend authorization |
| CORS/browser acceptance | Login, `/auth/me`, tab-reload refresh, and logout succeeded from `http://127.0.0.1:4300`; deeper tenant-list request correctly returned `403` for the fixture user's grants |
| Security review | Source-level review of the changed frontend auth path; no credential/token logging or URL token use was added |

The successful Angular production build reports existing budget warnings:
the initial bundle is about 790 kB against the 500 kB warning budget, and
`pos.component.scss` and `online-ordering.component.scss` slightly exceed the
5 kB component-style warning budget. Budgets were not increased to hide them.

## Historical blockers, evidence, and risk (original Prompt 051 assessment)

1. **Runtime authorization/context coverage is incomplete.** Live login,
   `/auth/me`, refresh-on-reload, and logout passed, but the synthetic fixture
   user received `403` for deeper tenancy options, and no Restaurant A/B
   forged-context request was made. Unit coverage confirms the client uses its
   selected context; it cannot prove backend isolation. Risk: tenant scope
   behavior remains unaccepted end-to-end. This blocks declaring Prompt 051
   complete and blocks production readiness, but does not prevent development
   of the documented foundation.
2. **Capability grants are not provided by the inspected `/auth/me` contract.**
   The guard therefore denies unless a backend-authoritative capability source
   is explicitly wired. Evidence: sanitized current-user DTO and auth controller.
   Risk: capability-aware menu/route visibility cannot yet be activated.
   This blocks protected domain navigation integration until an authorized
   backend capability source is agreed; backend endpoint behavior remains
   authoritative regardless.
3. **Tenant option lists are permission-protected.** The current user response
   supplies only organization ID; workspace/restaurant/outlet availability
   depends on the user's actual tenancy-read grants. Errors are surfaced.
   Evidence: tenancy route middleware and frontend context option service.
   Risk: users without these grants cannot choose deeper contexts. This must
   be validated with the intended synthetic roles before domain integration.

## Historical next integration boundary (at original assessment)

Before a production capability-driven shell or domain API integration, run the
dedicated synthetic-user acceptance matrix against PostgreSQL, Redis, backend,
and Angular with mocks disabled. Verify allowed/denied users and attempt a
forged tenant context against the backend. Obtain a backend-supported,
scope-aware capability source rather than inferring grants from client routes.
No Prompt 051A is created by this report.

## 051-R Runtime Acceptance Closure

### STATUS: PARTIAL

The existing Prompt 051-R implementation is present, and the isolated
PostgreSQL/browser acceptance was partially completed. **Prompt 051-R is not
complete, and Prompt 052 is not unblocked.**

### Runtime environment and configuration

- Environment: Windows; Node.js `v24.19.0`, npm `11.5.2`.
- PostgreSQL: dedicated local PostgreSQL 18.6 acceptance container, host
  `127.0.0.1:55432`; a new database,
  `restaurant_051r_runtime_20261004`, was created for this run. The existing
  `restaurant_prompt050` database in the same instance was left untouched.
- Runtime configuration used the application's existing conventions:
  `DATABASE_URL=postgres://[credentials redacted]@127.0.0.1:55432/restaurant_051r_runtime_20261004`,
  `INTEGRATION_RUNTIME=1`, `AUTH_CONTEXT_RUNTIME=1`, `NODE_ENV=test`.
  Runtime JWT values were generated in-process and are not recorded.
- All 27 migrations applied. Migration status showed all 27 current; the
  latest migration successfully went down and back up using the project
  migration commands.
- Redis: existing local Redis runtime on `127.0.0.1:56379`; `PING` returned
  `PONG`. The live backend logged Redis ready.
- Live backend origin: `http://localhost:3000`; Angular development origin:
  `http://localhost:4200`; CORS allowed the client origin. Angular API mocks
  remained disabled (`enableApiMocks: false`).
- No password, JWT, refresh token, or other secret is recorded here.

### Runtime acceptance matrix

`N/A — not applicable` is used for migrations, builds, and non-HTTP checks.
An explicitly unrun test is marked **BLOCKING** for Prompt 051-R closure.

| TEST | EXPECTED | ACTUAL | HTTP STATUS | PASS/FAIL |
| --- | --- | --- | --- | --- |
| Fresh isolated PostgreSQL database and migrations | Clean database; all migrations apply; schema current; supported down/up succeeds | New database created; all 27 migrations applied/current; latest migration down/up succeeded | N/A — migration commands | PASS |
| Real tenant fixture and database relationships | Organizations A/B, workspaces, restaurants, outlets, six users and their roles/assignments persist without cross-tenant grants | 2 organizations, 2 workspaces, 2 restaurants, 3 outlets, 6 users, 6 roles, 5 assignments; cross-organization outlet assignment count 0 | N/A — database queries | PASS |
| Five active-user login, `/auth/me`, capabilities, context-options | Every active user authenticates and receives data scoped to effective grants | All five active login helpers succeeded; `/auth/me`, capabilities, context-options assertions passed | Login 200; `/me` 200; capabilities 200; context-options 200 | PASS |
| Inactive-user login | Backend inactive-user policy rejects authentication | `ACCOUNT_INACTIVE` returned; no active token was issued | 403 | PASS |
| Restaurant A administrator, Outlet A1/A2 users, restricted user, Restaurant B administrator context and grants | Only assigned organization/context is returned; capability includes actual assigned catalog grant | Runtime assertions passed for all five users; A1/A2 sibling and B scopes were not included in their context lists | Capabilities 200; context-options 200 | PASS |
| Forged organization, workspace, restaurant, and outlet headers | Each forged hierarchy is denied and foreign tenant data is not returned | All four forged-context requests denied | 403 for each | PASS |
| Cross-organization / cross-restaurant and cross-outlet resource GET | Foreign and sibling resources are denied; an authorized A1 resource remains readable | Organization B outlet and sibling A2 denied; assigned A1 read succeeded | B1 GET 403; A2 GET 403; A1 GET 200 | PASS |
| Cross-resource PUT/DELETE where supported | Foreign resource mutations are denied and do not mutate data | These mutation attempts were not exercised | N/A — not run | BLOCKING |
| Capability endpoint: missing, invalid, expired token; foreign `scopeId`; unknown query field | Authentication/authorization/validation fails closed | Missing/invalid/expired denied; foreign organization scope denied; unknown `userId` query rejected | 401, 401, 401, 403, 400 respectively | PASS |
| Capability and underlying permission revocation | Capability matches successful protected action, then disappears and backend denies after permission removal | Capability present and outlet read succeeded before revocation; access-administration DELETE succeeded; capability disappeared and protected read was denied | Initial GET 200; permission DELETE 200; refreshed capabilities 200; subsequent GET 403 | PASS |
| User-role assignment revocation (separate from removing a permission from a role) | Remove a user’s role assignment through access administration and verify effective capability/access disappears | The runtime suite removed a role permission, not the user-role assignment itself | N/A — not run | BLOCKING |
| Live Angular browser login, current user, context options, capabilities, navigation with mocks disabled | Live backend calls work on the real development origin; granted navigation succeeds and unauthorized navigation is denied | Restaurant A administrator logged in; current user/context/capabilities loaded; authorized `/outlets` navigation succeeded; `/dashboard` without its grant redirected to `/forbidden` | Login 200; `/me` 200; context-options 200; capabilities 200 | PASS |
| Browser context switch and capability cache invalidation | Switch A2 to A1 refreshes context-bound capabilities; stale capabilities are not reused | UI selected A2 then A1; backend logged a fresh capabilities request for each outlet scope and the selected context changed | Capabilities 200 for both scopes; context-options 304 revalidated | PASS |
| Browser capability/route manipulation | Forged client capability may alter UX only; protected backend operation remains denied | DevTools changed in-memory capability/context state and route navigation succeeded; real protected outlet request remained denied | Backend operation 403 | PASS |
| Angular caller-supplied context headers and backend rejection | Interceptor replaces forged organization/workspace/restaurant/outlet values; backend independently rejects forged scope | Angular interceptor test now asserts all four replacements; live backend suite denied forged hierarchy headers | Client unit test passed; backend 403 for each forged context | PASS |
| Browser logout and protected access afterward | Authentication, capabilities, selected context and refresh session clear; protected API requires authentication | UI logout cleared auth/user/capability/context/session state; runtime test denied protected access after logout | Logout 200; protected request after logout 401 | PASS |
| Refresh-failure cleanup | Failed refresh returns user to login and clears session/context state | Invalid refresh failed; protected navigation returned to `/login`; refresh storage and legacy auth keys were absent | Refresh 401 | PASS |
| Security log review | No password, access/refresh token, authorization header or capability payload is logged | Inspected live request logs; only method/route/status and synthetic identity/context metadata appeared | N/A — log inspection | PASS |
| Redis runtime | Redis is available if required; runtime gates remain enabled | Existing Redis returned `PONG`; live backend reported Redis ready | Redis PONG; readiness HTTP 200 | PASS |
| Browser switch to A1 after its permission was revoked | No revoked/stale capability or unauthorized context is retained | A1 login succeeded; after its final permission had been revoked, context-options returned 200 with no grant-derived hierarchy and Angular failed closed at `/context-error`; no stale admin capability was retained | Login 200; `/me` 200; context-options 200 | PASS — fail-closed |

During the live browser run, switching from Restaurant A administrator to a
second account initially exposed stale `ApplicationContextService` readiness.
The service now resets and invalidates in-flight completion state on auth
session changes; a regression test verifies that the next session reloads
options and capabilities. The full Angular suite passes with this fix.

The existing `auth-context.postgres.runtime.test.ts` suite is gated on
`AUTH_CONTEXT_RUNTIME=1`. It was enabled against the fresh database and passed:
1 suite, 5 tests. Its permission-revocation case removes a role permission;
it does not test deleting a `UserRoleAssignment`.

### Regression commands

| TEST | EXPECTED | ACTUAL | HTTP STATUS | PASS/FAIL |
| --- | --- | --- | --- | --- |
| `npm run server:test -- server/tests/integration/auth-context.postgres.runtime.test.ts` with runtime gates enabled | Real PostgreSQL auth/context integration suite passes | 1 suite, 5 tests passed against `restaurant_051r_runtime_20261004` | N/A — test runner | PASS |
| `npm run server:test` | Backend tests pass without disabling tests | 73 suites and 206 tests passed; 19 suites and 114 tests were skipped by runtime gates | N/A — test runner | PASS |
| `npm run server:build` | Backend TypeScript build succeeds | Succeeded | N/A — build | PASS |
| `npm test -- --watch=false` | Angular tests pass | Chrome 154: 41 tests passed, including session-change reset and forged values for all four context headers | N/A — test runner | PASS |
| `npm run build:client` | Angular client build succeeds without increasing warning budgets | Succeeded; existing warnings: initial bundle 837.44 kB vs 500 kB budget; POS styles 5.54 kB and online-ordering styles 5.22 kB vs 5 kB budgets | N/A — build | PASS |

### R1 acceptance result and gate (historical)

**STATUS at R1: PARTIAL.** Cross-resource mutations, user-role assignment
removal, and full capability-set comparison had not yet been exercised at
that checkpoint. Those R1 gaps were addressed in the R2 acceptance below,
except for the currently unavailable outlet-scoped DELETE path.

The R2 result below supersedes this historical gate. No Prompt 052 work was
started.

## 051-R2 Final Runtime Closure

### STATUS: PARTIAL

R2 ran against a fresh isolated PostgreSQL 18.6 database,
`restaurant_051r2_runtime_20261004`, with `DATABASE_URL`,
`INTEGRATION_RUNTIME=1`, `AUTH_CONTEXT_RUNTIME=1`, and `NODE_ENV=test`. All 27
migrations applied and were current. The fixture contained 2 organizations,
2 workspaces, 3 restaurants, 4 outlets, 7 users (6 active, 1 inactive), 7
roles, and 6 active user-role assignments after role reassignment. The
existing Prompt 050 database was not used.

These R2 acceptance requests used Supertest against the real Express app and
PostgreSQL; no Angular browser run was needed because no UI changes were made.
The requested Angular test/build regressions were run separately.

The runtime capability expectation was independently derived from persisted
active user-role assignments, role status, role-permission rows, permission
status, and the fixture's organization/workspace/restaurant/outlet hierarchy.
The complete normalized capability array was compared with the endpoint
response before role removal, after removal, after re-login, and after
reassignment, and for Organization A and Organization B administrators. The
endpoint returns the request's `scopeType` and `scopeId` alongside its
capability array; those values were asserted exactly, and foreign-organization
scope queries were denied in both directions.
The API carries the requested scope identifier at the response level; the
individual capability tuples contain domain/action/permission-scope only.

| TEST | EXPECTED | ACTUAL | STATUS |
| --- | --- | --- | --- |
| Cross-tenant PUT | Organization A user cannot change an Organization B resource; persisted value stays unchanged | Outlet B1 settings PUT denied; PostgreSQL retained the baseline value | PASS — 403 |
| Cross-tenant DELETE | Organization A user cannot delete/deactivate an Organization B resource; row remains active | Customer in Organization B denied; PostgreSQL status remained `ACTIVE` | PASS — 403 |
| Cross-restaurant PUT | Restaurant A-scoped user cannot change a different Restaurant A resource; persisted value stays unchanged | Restaurant A2 settings PUT denied; PostgreSQL retained the baseline value | PASS — 403 |
| Cross-restaurant DELETE | Restaurant A-scoped user cannot delete/deactivate a different restaurant's resource; row remains active | Restaurant A2 customer denied; PostgreSQL status remained `ACTIVE` | PASS — 403 |
| Cross-outlet PUT | Outlet A1 user cannot change Outlet A2 resource; persisted value stays unchanged | Outlet A2 settings PUT denied; PostgreSQL retained the baseline value | PASS — 403 |
| Cross-outlet DELETE | Outlet A1 user cannot delete an Outlet A2 resource; resource remains | Repository route inspection found no existing DELETE handler authorized at OUTLET scope. Existing DELETE routes used for this matrix authorize at restaurant or organization scope; they cannot establish outlet-level isolation. No 404 was treated as an authorization pass. | BLOCKING — unavailable route |
| Authorized positive PUT | Correctly authorized user can update a mutable resource; change is persisted and then restored | Outlet A1 and Restaurant A settings PUTs returned success; values were read back from PostgreSQL and restored to their fixture baselines | PASS — 200 |
| Authorized positive DELETE | Authorized user can delete/deactivate a disposable resource | Disposable Restaurant A customer DELETE succeeded and persisted status `INACTIVE` | PASS — 200 |
| Role-assignment capability | USER-A1 receives a known Role-A1 capability and can call its protected endpoint | Outlet A1 capability set included `outlets.READ.OUTLET`; protected outlet GET succeeded | PASS — 200 |
| User-role assignment removal | Remove USER-A1 -> Role-A1 using the access administration API; do not remove role permissions | DELETE API returned success; assignment row was soft-deleted; complete RolePermission snapshot was unchanged | PASS — 200 |
| Capability set after role removal | Recompute the complete expected set independently; role-derived capabilities disappear | Full endpoint set exactly matched the independently derived empty set for the requested A1 outlet scope | PASS |
| Protected endpoint after role removal | Previously permitted endpoint is denied | Outlet GET denied after assignment removal | PASS — 403 |
| Re-login after role removal | Fresh login retains no role-derived capability or protected access | Re-login succeeded; full set still matched the empty expected set; outlet GET denied | PASS — 403 |
| Role reassignment | Restore USER-A1 -> Role-A1 through access administration; capability and access return | Role assignment API returned success; soft-deleted assignment row was restored; original RolePermission rows remained unchanged; capability set and GET access returned | PASS — 201 assignment; 200 GET |
| Complete capability set | Actual set exactly equals independent derivation; no missing or extra capability | Normalized complete sets matched for Outlet A1 before removal, after removal/re-login, after reassignment, and for Organization A/B administrator scopes | PASS |
| Capability scope correctness | Scope type and identifier correspond to requested, assigned hierarchy; no foreign scope is accepted | Top-level response `scopeType`/`scopeId` matched every tested request; expected capability tuples were independently filtered by persisted assignment lineage; foreign scope queries returned 403 both ways | PASS |
| Cross-tenant capability absence | Organization A and B users receive only their independently derived sets; neither can query the other organization | Full sets matched for each organization's administrator; cross-organization scope queries denied in both directions | PASS |
| Post-revocation complete set | Complete actual set equals independently derived set after UserRoleAssignment removal | Exact normalized arrays matched (empty at the A1 outlet scope); role permissions were not changed | PASS |
| Database integrity | Unauthorized targets unchanged; positive PUT restored; authorized DELETE persisted; role assignment lifecycle and tenant relationships correct | Settings/customer snapshots verified; assignment tombstone then active restoration verified; complete RolePermission snapshot unchanged; SQL integrity query found zero cross-organization assignment/scope links | PASS |
| Audit verification | Existing audit policy records successful role assignment/removal, successful mutations, and denied mutations | Successful `ROLE_REMOVED`/`ROLE_ASSIGNED`, settings UPDATE, and customer DELETE audit rows found; authorization-denied audit rows found for all five denied mutation attempts | PASS |
| Runtime PostgreSQL suite | Gated auth/context/mutation/lifecycle acceptance passes on real PostgreSQL | `auth-context.postgres.runtime.test.ts`: 1 suite, 7 tests passed against the fresh database | PASS |
| Backend regression | `npm run server:test` passes without disabling tests | 73 suites / 206 tests passed; 19 suites / 116 runtime-gated tests skipped | PASS |
| Frontend regression | `npm test -- --watch=false` passes | Chrome 154: 41 tests passed | PASS |
| Builds | `npm run server:build` and `npm run build:client` pass without budget increases | Both builds passed; client reports existing initial-bundle and POS/online-ordering style budget warnings | PASS |

### R2 status at that checkpoint (superseded by R3)

**STATUS: PARTIAL.** The only remaining failed acceptance item is:

- **Cross-outlet DELETE — BLOCKING.** There is no existing outlet-scoped
  DELETE resource operation to test. The available outlet settings API
  supports PUT but no DELETE; other DELETE routes use restaurant- or
  organization-level authorization. Adding a new endpoint or changing scope
  semantics would exceed this acceptance-only task and was not done.

At R2, the missing outlet DELETE surface was treated as blocking pending a
contract review. R3 below determines it is not applicable under the existing
domain contract. No Prompt 052 work was started in R2.

## 051-R3 Outlet Delete Surface Review

### DELETE route inventory

Searched `server/src` for `router.delete`, `app.delete`, indirect
`router[...]` dispatch, and DELETE/destroy handlers; then inspected each
registered route and its authorization resolver. No `app.delete` or
indirectly-dispatched DELETE route was found. There are no DELETE handlers in
the authentication, tenancy, inventory, orders, payments, procurement,
notifications, or kitchen route modules.

The API prefix is `/api/v1`; the table lists module-relative paths. Every
active DELETE handler found is included below. Where a module registers a
route through a helper, each actual route is listed separately.

| Module / entity | Route | Capability and authorization scope | Resource ownership / tenant constraint | Outlet ID authoritative for authorization? |
| --- | --- | --- | --- | --- |
| Access — user-role assignment | `DELETE /users/:id/roles/:roleId` | `users.REMOVE.ORGANIZATION` | Assignment selected by user, role, and request context; target user resolved to its organization | No; organization assignment management |
| Access — role permission | `DELETE /roles/:id/permissions/:permissionId` | `permissions.REMOVE.ORGANIZATION` | Role resolved to its owning organization | No; organization assignment management |
| Customers — customer | `DELETE /customers/:customerId` | `customers.DELETE.RESTAURANT` | Customer resolved by ID; authorization scope comes from the customer's `restaurantId`; controller deactivates it | No; customer is restaurant-owned |
| Customers — customer address | `DELETE /customers/:customerId/addresses/:addressId` | `customer-addresses.DELETE.RESTAURANT` | Parent customer resolves the restaurant; use case verifies address belongs to that customer | No; customer/address is restaurant-owned |
| Catalog — menu-item modifier-group link | `DELETE /menu-items/:id/modifier-groups/:modifierGroupId` | `menu-items.UPDATE.RESTAURANT` | Menu item resolver supplies its restaurant; removes the association, not the item | No; menu item is restaurant-owned |
| Workforce — staff outlet assignment | `DELETE /workforce/staff/:id/outlets/:assignmentId` | `workforce-outlet-assignments.DELETE.RESTAURANT` | Assignment selected by ID, staff ID, and authenticated `restaurantId`; primary assignment cannot be removed; audit records the row's outlet | No; although the row has an `outletId`, route authorization is explicitly restaurant-wide and does not resolve authorization to that outlet |
| Workforce — department | `DELETE /workforce/departments/:id` | `workforce-departments.DELETE.RESTAURANT` | Helper constrains row to authenticated restaurant and marks it inactive | No; department is restaurant-owned |
| Workforce — job title | `DELETE /workforce/job-titles/:id` | `workforce-job-titles.DELETE.RESTAURANT` | Helper constrains row to authenticated restaurant and marks it inactive | No; job title is restaurant-owned |
| Workforce — staff availability | `DELETE /workforce/staff/:id/availability/:availabilityId` | `workforce-availability.DELETE.RESTAURANT` | Row constrained by staff ID and authenticated restaurant; audit recorded before hard deletion | No; route permit resolves to restaurant (only workforce attendance explicitly resolves outlet scope) |
| Workforce leave — holiday | `DELETE /workforce/holidays/:id` | `workforce-holidays.DELETE.RESTAURANT` | Row is resolved in authenticated restaurant and marked inactive; optional outlet association is resource/audit data | No; optional `outletId` does not change authorization scope |
| Workforce leave — workday rule | `DELETE /workforce/workday-rules/:id` | `workforce-workday-rules.DELETE.RESTAURANT` | Row is resolved in authenticated restaurant and marked inactive; may carry an outlet association | No; route permission remains restaurant scope |
| Workforce performance — target | `DELETE /workforce/performance/targets/:id` | `workforce-performance-targets.DELETE.RESTAURANT` | SQL update matches target and authenticated restaurant and marks it inactive | No; restaurant-owned target |
| CRM — segment membership | `DELETE /crm/segments/:id/members/:customerId` | `crm-segments.MANAGE_MEMBERS.RESTAURANT` | Segment must belong to authenticated restaurant; removes membership row | No; restaurant-owned segment membership |
| Feedback — attachment metadata | `DELETE /feedback/:id/attachments/:attachmentId` | `feedback-attachments.DELETE.RESTAURANT` | SQL delete joins parent feedback and constrains feedback to authenticated restaurant | No; feedback is restaurant-owned |
| Expenses — attachment metadata | `DELETE /expenses/:id/attachments/:attachmentId` | `expenses-attachments.DELETE.RESTAURANT` | SQL delete joins parent expense and constrains expense to authenticated restaurant | No; expense is restaurant-owned |
| Loyalty — account | `DELETE /loyalty/accounts/:accountId` | `loyalty-accounts.DELETE.RESTAURANT` | Account resolver supplies owning restaurant; operation closes the account | No; loyalty account is restaurant-owned |
| Loyalty — reward | `DELETE /loyalty/rewards/:rewardId` | `loyalty-rewards.DELETE.RESTAURANT` | Reward resolver supplies owning restaurant; operation deactivates reward | No; reward is restaurant-owned |
| Reporting — report definition | `DELETE /reporting/definitions/:id` | `reporting-definitions.DELETE.RESTAURANT` | Service updates definition in authenticated restaurant to `INACTIVE` | No; report definition is restaurant-owned |

The route search also found lifecycle endpoints that are not DELETE routes:

| Module / entity | Route | Capability and scope | Behavior | Outlet-scoped DELETE? |
| --- | --- | --- | --- | --- |
| Workforce — staff | `POST /workforce/staff/:id/deactivate` | `workforce-staff.DEACTIVATE.RESTAURANT` | Marks restaurant staff profile inactive | No |
| Workforce — shift | `POST /workforce/shifts/:id/deactivate` | `workforce-shifts.DEACTIVATE.RESTAURANT` | Deactivates restaurant shift definition | No |
| Workforce leave — leave type / policy | `POST /workforce/leave-types/:id/deactivate`; `POST /workforce/leave-policies/:id/deactivate` | `workforce-leave-types.DEACTIVATE.RESTAURANT`; `workforce-leave-policies.DEACTIVATE.RESTAURANT` | Deactivates restaurant-owned configuration | No |
| Expenses — category | `POST /expenses/categories/:id/deactivate` | `expenses-categories.DEACTIVATE.RESTAURANT` | SQL update constrains category to authenticated restaurant | No |
| Feedback — category | `POST /feedback/categories/:id/deactivate` | `feedback-categories.DEACTIVATE.RESTAURANT` | SQL update constrains category to authenticated restaurant | No |
| Online ordering — session | `POST /online-ordering/sessions/:id/close` | `online-ordering.MANAGE.RESTAURANT` | Closes restaurant-owned session | No |
| Kitchen — KOT | `POST /kots/:id/void` | `kot.VOID.OUTLET` | Resolves the KOT's actual outlet and voids it; this is an explicit state transition, not deletion or deactivation | No; outlet-scoped mutation, but not a DELETE contract surface |

### Outlet-scoped DELETE qualification

**`OUTLET_SCOPED_DELETE_SURFACE = NOT_DEFINED_BY_CURRENT_DOMAIN_CONTRACT`.**
None of the existing DELETE handlers authorizes a deletion against an
authoritative outlet scope. The workforce staff-outlet-assignment DELETE is
the nearest match because its resource row references an outlet, but the
existing contract explicitly requires `workforce-outlet-assignments.DELETE`
at `RESTAURANT` scope and constrains the row to the authenticated restaurant.
An outlet-only assignment does not satisfy that restaurant-scope check.
Restaurant-scoped administrators can manage these assignments across their
restaurant as defined by that capability; this is not an outlet-scoped route
and was not represented as an outlet isolation test.

No outlet-scoped DELETE runtime test was performed: there is no qualifying
route on which to execute either the authorized positive control or the
cross-outlet denial control. No result is claimed for either DELETE case.

The KOT `POST .../void` operation is genuinely outlet-scoped and resolves
authorization from the KOT's database-owned outlet ID, but its domain
operation is voiding a kitchen ticket, not deleting a resource. Recasting it
as DELETE would change business semantics.

Outlet settings have outlet-scoped GET and PUT, but no DELETE. Adding a DELETE
to settings, changing another resource's authorization scope, or treating a
void/close/deactivate action as DELETE would introduce artificial domain
behavior and is out of scope.

### Security review and acceptance

| Check | Evidence | Result |
| --- | --- | --- |
| Outlet-scoped GET isolation | R2 PostgreSQL test: authorized Outlet A1 outlet GET returned 200; sibling A2 and Organization B outlet GETs were denied | PASS |
| Outlet-scoped PUT isolation | R2 PostgreSQL test: Outlet A1 settings PUT succeeded and was restored; A1-to-A2 and A1-to-B1 settings PUTs returned 403; target settings remained unchanged | PASS |
| Forged outlet context cannot widen access | Runtime forged sibling outlet context/header request returned 403; authentication and authorization layers independently validate hierarchy and target resource | PASS |
| Capability scope and tenant lineage | Independently derived full capability sets from persisted assignments/roles/permissions matched; requested scope IDs were checked; cross-organization capability-scope requests returned 403 in both directions | PASS |
| Restaurant/organization DELETE is not an outlet-scope bypass | Each DELETE route resolves a restaurant/organization-owned target, or explicitly uses the existing restaurant-wide workforce assignment capability. No generic endpoint deletes an outlet entity by caller-supplied `X-Outlet-Id`; an outlet assignment alone cannot satisfy a restaurant-scope capability check | PASS — existing scope contract |
| Cross-tenant and cross-restaurant isolation | R2 DELETE and PUT attempts returned 403 with unchanged target state; authorized controls succeeded; denied audit events were recorded | PASS |
| Role revocation and reassignment | R2 removed the user-role assignment without modifying `RolePermission`, compared complete capability sets before/after and after re-login, denied protected access, then reassigned and restored access | PASS |
| Database integrity and audit | R2 queried persisted state; zero cross-organization role/scope assignments; successful mutation/assignment and denied authorization audit evidence verified | PASS |
| Backend regression | `npm run server:test`: 73 suites / 206 tests passed; 19 runtime-gated suites / 116 tests skipped by existing gates | PASS |
| Backend build | `npm run server:build` | PASS |
| Frontend regression | `npm test -- --watch=false`: Chrome 154, 41 tests passed | PASS |
| Frontend build | `npm run build:client`: passed; existing bundle and component-style budget warnings unchanged; no budgets increased | PASS |

R3 required no source or test-code changes; it is a route-contract review.
The runtime evidence above is from the preceding fresh R2 PostgreSQL
acceptance run. For this R3 closure, the requested regression commands were
rerun: `npm run server:test` passed with 73 suites / 206 tests passed and 19
suites / 116 runtime-gated tests skipped; `npm run server:build` succeeded;
`npm test -- --watch=false` passed with 41 tests; and `npm run build:client`
succeeded with the existing initial-bundle and POS/online-ordering style
budget warnings. No budgets were increased and no tests were disabled.

### Final status and Prompt 052 recommendation

**STATUS: COMPLETE — CONTRACT-LIMITED ACCEPTANCE.**

The outlet-scoped DELETE case is **not applicable** because the current API
contract exposes no such operation. This is a **CONTRACT LIMITATION, not a
SECURITY FAILURE**. No outlet DELETE test is claimed as passed. Existing
outlet-scoped GET/PUT, forged-context denial, cross-scope authorization,
complete capabilities, role revocation, database integrity, audit, and
regressions passed.

**PROMPT 051-R = COMPLETE**

**READY FOR: PROMPT 052 — TENANT / RESTAURANT / OUTLET CONTEXT INTEGRATION**

Prompt 052 was not implemented in this task.
