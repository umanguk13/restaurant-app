# Prompt 096 — Restaurant/Outlet Acceptance Closure & First-Release Scope Baseline

## Final status

**`RESTAURANT_OUTLET_ACCEPTANCE_PARTIAL`**

The authenticated restaurant/outlet API acceptance now passes against a freshly provisioned, identity-verified disposable PostgreSQL database. The run verified persistence, authorization, validation, tenant boundaries, pagination, successful detail reads, and create/update audit records. A confirmed UI error-state defect was fixed. Authenticated browser acceptance remains unverified, and the expanded Angular Karma suite did not complete with a clean final run after its assertions were corrected. Restaurant/outlet administration is therefore not declared fully accepted or complete.

## Executive summary

- Re-read the Prompt 093, 094, and 095 reports, the CORE roadmap, Prompt 085 runner and report, current restaurant/outlet client and server implementations, and their test surfaces.
- Re-ran the Prompt 085 isolated PostgreSQL runner in authenticated tenancy mode. It verified the disposable target, applied all 36 migrations, ran 9 runtime tests with 0 failures and 0 skips, and removed its owned containers, volume, network, and image.
- Added runtime assertions for paginated restaurant/outlet lists, successful restaurant/outlet detail retrieval after updates, and persisted tenancy audit records for create/update.
- Added Angular UI assertions for API-backed list/detail rendering, pagination, empty and error states. A failing assertion exposed that API list errors also displayed a misleading empty state; the template now hides list content while an error is active.
- No database schema, migration, authorization policy, feature scope, aggregator behavior, or production configuration changed.
- The requested P0/P1/P2 product scope and revised workstream sequence are recorded in the existing roadmap. No catalog, branding, migration, aggregator, P1, or P2 feature was implemented.

## Repository state and safeguards

- Initial branch: `main`
- Initial revision: `c71413f7644e1110b88be69b92ea6415c8b63a53`
- Initial worktree: extensively dirty, with tracked changes and untracked client, server, documentation, infrastructure, and runtime artifacts.
- Initial staging area: empty.
- Preserved all pre-existing work. No unrelated edits, staging, commit, reset, cleanup of pre-existing files, stash, or push was performed. Only the scoped files listed below were changed for this prompt. The successful client build wrote to the existing ignored build-output location; no generated output was added to the deliverables.
- A numbering collision exists: the existing workflow tracker records a historical Prompt 096 for workflow bootstrap. The specifically requested report path for this task is distinct and was used without overwriting the historical report. The tracker was not changed; choose a unique prompt number before authorizing the next prompt.

## Evidence inspected

- [Prompt 093 core completion audit](PROMPT-093-CORE-APPLICATION-COMPLETION-AUDIT-FINAL.md)
- [Prompt 094 restaurant/outlet administration](PROMPT-094-RESTAURANT-OUTLET-ADMIN-FINAL.md)
- [Prompt 095 PostgreSQL runtime acceptance](PROMPT-095-RESTAURANT-OUTLET-RUNTIME-ACCEPTANCE-FINAL.md)
- [Core completion roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md)
- [Prompt 085 isolated PostgreSQL runtime report](PROMPT-085-ISOLATED-POSTGRESQL-RUNTIME-ACCEPTANCE-FINAL.md), [runner script](../../scripts/run-prompt085-runtime.ps1), [runner helper](../../server/tests/helpers/prompt085-runner.ts), and [container identity guard](../../server/tests/helpers/aggregator-runtime-target.ts)
- Restaurant/outlet administration component, template, API service, component/API specs, route wiring, tenancy validators/controllers/models/repositories, authorization middleware/capabilities, audit model, and PostgreSQL auth-context runtime test.
- Root package scripts and dependencies, Angular/Karma configuration, and repository searches for Playwright, Cypress, WebDriver, and Puppeteer.

## Acceptance matrix

| # | Acceptance behavior | Result | Method and evidence | Remaining limitation |
|---|---|---|---|---|
| 1 | Authenticated authorized user can list restaurants | **PASS** | Isolated PostgreSQL HTTP test `persists authorized restaurant and outlet administration while enforcing parent tenant scopes`; restaurant rows are scoped to the authorized workspace and exclude another tenant. | Does not prove the authenticated browser navigation journey. |
| 2 | Authenticated user can list outlets within the correct restaurant/workspace scope | **PASS** | Same isolated PostgreSQL HTTP test; outlet list scoped to Restaurant A includes its outlets and excludes another tenant. | Browser context selection and visible list remain unverified. |
| 3 | Restaurant and outlet detail views load persisted API data | **BLOCKED** | Runtime test now performs successful authenticated GET detail reads after persisted updates; API-client tests cover GET endpoints and Angular detail-binding tests were added. The final expanded Karma run did not complete cleanly after correcting its assertions. | No authenticated browser detail-view acceptance; final expanded component suite still needs a clean run. |
| 4 | Valid restaurant/outlet creation persists successfully | **PASS** | Isolated PostgreSQL HTTP test creates both records and reads them back from Sequelize with their expected Workspace/Restaurant parents. Existing component create-flow tests also executed successfully in the earlier focused run. | Browser create-and-reload journey remains unverified. |
| 5 | Valid updates persist after reloading data | **PASS** | Isolated PostgreSQL HTTP test verifies updated rows by database readback and then GETs the persisted detail responses. Existing component update/reload test passed in the earlier focused run. | Browser reload and context-switch acceptance remain open. |
| 6 | Pagination behaves correctly where supported | **PASS** | Runtime test checks pages 1 and 2 for restaurant and outlet lists, totals, page metadata, and distinct records. API service pagination and component pagination tests were also exercised. | Browser pagination on an authenticated running application remains unverified. |
| 7 | Unauthorized users cannot access protected administration operations | **PASS** | Runtime test asserts unauthenticated restaurant creation is 401 and restricted-user outlet creation is 403; broader auth-context suite also passes protected-route denials. | Not an exhaustive role/capability permutation. |
| 8 | Cross-tenant/workspace access is rejected | **PASS** | Runtime test asserts foreign Workspace restaurant creation and foreign Restaurant outlet creation are 403, cross-tenant detail read is 403, parent reassignment is 400, and stored parents remain unchanged. | Evidence covers selected fixtures and scopes, not every possible assignment combination. |
| 9 | Invalid input produces appropriate validation errors | **PASS** | Runtime test sends an invalid restaurant body and receives HTTP 400; parent fields on update are rejected with 400. Existing Joi schemas reject unknown fields and validate required fields. | Browser validation affordances were not exercised in a real authenticated browser. |
| 10 | API failures and empty states are handled correctly in the UI | **PASS** | Rendered Angular tests passed in the earlier 12-test focused run after the template fix: empty state is shown for an empty successful response; API failure shows an alert and no misleading empty state. | These are Karma component tests, not authenticated browser acceptance. |
| 11 | Frontend displays server responses rather than misleading mock/local-only state | **PASS** | Active component calls `RestaurantOutletAdminApiService`; service specs assert canonical `/restaurants` and `/outlets` calls; rendered list test asserts API-returned restaurant data. No active mock-backed admin workflow was found. | The final expanded test suite needs a clean rerun; no production browser session was tested. |
| 12 | Audit records are created where required by existing conventions | **PASS** | Runtime test reads `audit_logs` after create and update for each resource and verifies `TENANCY`, `SUCCESS`, organization/workspace/restaurant/outlet scope, and `CREATE`/`UPDATE` actions. | Audit write failures are logged by existing controller behavior; failure-injection was not part of this acceptance. |

### Browser acceptance and reproducible blocker

**Authenticated browser acceptance was not run.** The repository has Angular/Karma component testing but no Playwright, Cypress, WebDriver, Puppeteer, or authenticated administration E2E harness. The Prompt 085 runner is deliberately internal-only, publishes no database ports, runs Jest inside its disposable runner, and removes the owned stack after completion. It does not expose a frontend/API path to an authenticated browser. No test credentials were invented and no database/service was exposed to work around that isolation.

To close the gap safely, provide an approved browser harness that:

1. Provisions a uniquely owned disposable PostgreSQL instance and private test network; verifies database/server identity and an empty schema before migrations or fixtures.
2. Starts the API, Angular application, and browser runner on that private test network, without publishing the database port. Permit only the browser-to-test-app path required by the harness.
3. Uses synthetic least-privilege test identities created by controlled fixtures; does not bypass auth, scope checks, or validation.
4. Exercises restaurant/outlet list, detail, create, update, reload, pagination, validation/API errors, and authorized context switching; verifies persisted parents and audit rows.
5. Removes only positively verified test-owned containers, network, and volume, and records the cleanup check.

Until that harness is available and executed, CORE-01 remains partially accepted.

## Confirmed fix and test additions

- **UI defect fixed:** the list panel rendered its empty state after a failed list request because it tested only whether the result array was empty. The panel now renders only when there is no active load error, preventing an API failure from appearing as “no records.”
- **Runtime test strengthened:** adds restaurant/outlet page metadata and record separation, successful persisted detail reads after updates, and audit-record readback for create/update.
- **Angular component tests added:** cover rendered API list values, restaurant/outlet form values from detail responses, page navigation, empty state, and API error presentation.
- No production backend defect or schema issue was confirmed; no backend application code was changed.

## Files changed

- `client/src/app/features/admin/admin.component.html` — suppress list/empty-state rendering during an API error.
- `client/src/app/features/admin/admin.component.spec.ts` — rendered list/detail/pagination/empty/error assertions and router test dependencies.
- `server/tests/integration/auth-context.postgres.runtime.test.ts` — API pagination, successful detail, and audit persistence assertions.
- `docs/restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md` — P0/P1/P2 baseline, acceptance gap, dependencies, and revised sequence.
- This report.

## Validation commands and results

Environment observed: Node.js `v24.20.0`, npm `11.5.2`, Docker Engine `29.8.1` (`linux` server), Chrome `156.0.0.0` on Windows. `node_modules` was present. No dependency was installed and no dependency manifest or lockfile was changed.

| Command / method | Result |
|---|---|
| `npm run server:test -- --runTestsByPath server\tests\unit\tenancy.use-cases.test.ts server\tests\integration\tenancy.routes.test.ts server\tests\integration\auth-context.postgres.runtime.test.ts` | **Exit 0**; 2 suites passed, 9 tests passed; 1 PostgreSQL suite and its 9 gated tests skipped in this database-free run. These skips are not counted as runtime passes. |
| `.\scripts\run-prompt085-runtime.ps1 -Execute -AuthContext` | **Exit 0**; isolated PostgreSQL runtime suite: 1 suite passed, 9 tests passed, 0 failed, 0 skipped. The updated restaurant/outlet acceptance ran in this execution. |
| `npx tsc -p server/tsconfig.spec.json --noEmit` | **Exit 0**; backend and test source type-check passed. |
| `npm run server:build` | **Exit 0**; TypeScript backend build passed. |
| `npm run build:client` | **Exit 0**; Angular build passed. Existing budget warnings remain: initial bundle 881.00 kB over the 500.00 kB budget; POS, Online Ordering, Inventory, and Orders style budgets exceeded. This is not a deployment or offline-build acceptance. |
| Focused Angular run before adding the expanded detail/list/pagination cases: `npm test -- --watch=false --browsers=ChromeHeadless --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts` | **Exit 0**; 12 tests passed after the error/empty-state fix. This is historical evidence for that smaller test set, not the final expanded set. |
| `npm test -- --watch=false --browsers=ChromeHeadless --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts` (expanded 16-test run before correcting assertions) | **Exit 1**; 14 tests passed and 2 new detail-form assertions failed because they checked `textContent` instead of input `.value`. The assertions were corrected; this run is not counted as a final pass. |
| Same exact focused Angular command after correcting the input-value assertions | **Exit 1; no test result**; build completed, but Chrome disconnected before reporting test execution results. |
| `npm test -- --watch=false --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts` | **Exit 1; no test result**; non-headless Chrome disconnected before reporting results. |
| `npm test -- --watch=false --browsers=ChromeHeadless --concurrency=1 --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts` | **Exit 1; no tests executed**; Angular CLI rejected `--concurrency` as an unknown argument. |
| VS Code `runTests` for the two focused specs | **Not run**; no VS Code test controller is registered in this environment. |
| `git diff --check`; targeted trailing-whitespace search across the five changed files | **Exit 0; no trailing whitespace matches.** `git diff --check` emitted only pre-existing LF-to-CRLF notices for unrelated tracked client files; the targeted check also covered the untracked report, roadmap, and source/test files. |

The non-headless Karma attempt also disconnected its Chrome process before producing test results. No clean final result is claimed for the expanded Angular suite. The valid shorter 12-test run does not cover all subsequently added cases.

## PostgreSQL isolation, migrations, and cleanup

The runtime command used the existing Prompt 085 runner in explicit `-AuthContext` mode. Before connecting, the script refused pre-existing named resources and independently verified its Compose ownership labels, internal network, no published ports, disposable volume, and PostgreSQL identity. The connected Sequelize identity matched the independent identity.

| Property | Observed value |
|---|---|
| Database / user | `restaurant_prompt085_claim_fencing` / `prompt085_runtime` |
| PostgreSQL | 18.6 (`server_version_num` 180006) |
| Server address | `172.18.0.2:5432` on the internal-only network |
| PostgreSQL system identifier | `7700511306761433128` |
| Public schema before migration | Empty |
| Migrations | All 36 applied through the existing `MigrationRunner.up()`; 035 and 036 were the terminal migrations |
| Host-published database ports | None |

After the runtime suite, ownership-checked cleanup removed the task containers, network, volume, and runner image; the script verified each absent. No production/shared/fallback database, host PostgreSQL service, or existing user data was touched. No down migration was run.

## P0/P1/P2 scope baseline

The complete baseline and acceptance language are in the [roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md). Summary:

- **P0:** operational platform (restaurants/outlets, POS/orders/KOT, catalog, inventory/procurement, customers/payments, reporting, users/roles/permissions/settings); tenant isolation, auditability, security, and deployment readiness; branch/franchise outlet model; outlet availability and pricing; restaurant branding and customer-facing experience; Zomato/Swiggy engineering workflows; and guided Petpooja migration.
- **P1:** workforce assignments, scheduling, shifts, attendance, availability, leave, workforce reporting, and aligned authorization.
- **P2:** provider-authorized reviews/ratings and derived insights; franchise royalties after contractual calculation rules are confirmed; advanced AI/analytics.
- No P1/P2 feature or future P0 catalog, branding, migration, or aggregator implementation was started here. Live aggregator activation still requires legitimate partner approvals/access and any certification.

## Revised sequence, estimates, and dependencies

Planning estimates only; not guaranteed totals:

| Sequence | Workstream | Estimated prompts |
|---|---|---:|
| 1 | Finish restaurant/outlet authenticated browser acceptance | 1 |
| 2 | Catalog administration with outlet assignment/availability/pricing designed in from the start | 3–5 |
| 3 | Restaurant branding and customer-facing ordering capabilities | 2–4 |
| 4 | Close administration/settings and remaining P0 operational-module acceptance | 4–7 |
| 5 | Petpooja migration and Zomato/Swiggy engineering workflows | 5–9 |
| 6 | Security, reconciliation, deployment, and first-release acceptance | 2–4 |

External dependencies include approved browser access to a disposable environment; Product decisions on franchise agreements, catalog pricing, settings and payment scope; authorized Petpooja exports/APIs; and legitimate aggregator partner access, agreements, credentials, sandbox, eligibility, and certification before live activation.

## Remaining risks and recommended next prompt

- CORE-01 remains **partially accepted** pending authenticated browser create/update/reload, pagination, and authorized context-switch evidence.
- Expanded Angular suite needs a clean execution after the assertion correction; browser-test infrastructure is not an existing capability in this repository.
- P0 baseline intentionally exceeds the current implementation. The roadmap's module statuses and historical reports remain evidence of gaps, not completion claims.
- Production deployment, current dependency/security review, and live aggregator access were not verified.

**Recommended next prompt:** resolve the prompt-number collision, then establish and execute an isolated authenticated browser acceptance harness for CORE-01. Do not begin catalog implementation in that acceptance task.

No files were staged or committed.
