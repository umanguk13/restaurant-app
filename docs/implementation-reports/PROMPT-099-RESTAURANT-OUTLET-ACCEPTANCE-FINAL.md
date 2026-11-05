# Prompt 099 — Resume Runtime Verification & Close Restaurant/Outlet Acceptance

## Final status

**PARTIAL**

The fresh Prompt 085 isolated PostgreSQL auth-context runtime and focused regression checks passed. The authenticated browser acceptance matrix was not run: the existing disposable topology contains PostgreSQL and a Jest runner only, with no API/frontend/browser services or reusable authenticated E2E fixture. CORE-01 remains partially accepted.

## Repository state and preservation

- Branch: `main`
- Starting revision: `c71413f7644e1110b88be69b92ea6415c8b63a53`
- Starting worktree: already extensively modified with tracked changes and numerous untracked project files/directories, including `docs/`, `scripts/`, `infrastructure/`, and `.tmp/`.
- Starting staging area: empty.
- Preserved all pre-existing work, including unrelated changes and Docker resources.
- No reset, stash, clean, discard, stage, commit, push, context switch, prune, Docker settings change, or removal of pre-existing resources was performed.
- Docker diagnostics initially showed the existing `buildx_buildkit_default` container running and `redis` stopped; both were present after cleanup. Existing volumes and default Docker networks remained.

## Docker health verification

All requested read-only diagnostics ran from the repository root before provisioning:

| Command | Exit | Evidence |
|---|---:|---|
| `docker version` | 0 | Docker CLI 29.8.1 and Docker Desktop Linux server 29.8.1 both responded. |
| `docker info` | 0 | Server reports `OSType=linux`, `Architecture=x86_64`, Docker Desktop 4.93.0, 8 CPUs, and 3.603 GiB memory. |
| `docker context show` | 0 | Active context is `desktop-linux`, matching the Prompt 085 Docker Desktop Linux endpoint used by the existing runner. |
| `docker ps` | 0 | Existing containers were inspectable; the buildx BuildKit container was running. |

The Linux engine was independently reachable and healthy. The named Prompt 085 containers, network, volume, and image were inspected before invocation and were absent; the inspection errors were the expected “not found” results, not daemon failures. No context was switched.

## Isolated PostgreSQL runtime

Command:

`.\scripts\run-prompt085-runtime.ps1 -Execute -AuthContext`

- Exit: **0**
- Reused the existing ownership-checked Prompt 085 runner. No fallback/shared/host/production database was contacted.
- The runner refused resource reuse, used its process-only generated password, checked resource labels and mounts, and independently verified the container-side PostgreSQL identity before starting the Jest runtime.

Verified disposable database/server identity:

| Property | Observed value |
|---|---|
| Database | `restaurant_prompt085_claim_fencing` |
| Database user | `prompt085_runtime` |
| PostgreSQL version | 18.6 (`server_version_num` 180006) |
| PostgreSQL system identifier | `7703455387994955815` |
| Task database container | `0cab8dc5a7cbec8300797134257510ec67b7092f8f2e7ac52d0315cc0c94b496` |
| Internal database address | `172.18.0.2:5432` |
| Network / port publishing | Internal bridge; no published database ports |

The runtime test's Sequelize connection independently returned the same database, user, system identifier, server address, port, and version.

Before migration, `information_schema.tables` for `public` returned `[]`; all **36** migrations were unapplied. `MigrationRunner.up()` completed successfully, and the post-migration status marked all **36/36** applied, including migrations 035 and 036.

The auth-context runtime suite executed:

`server/tests/integration/auth-context.postgres.runtime.test.ts`

- Jest suites: **1 passed, 0 failed**
- Tests: **9 passed, 0 failed, 0 skipped**
- Duration reported by Jest: **58.037 seconds**
- Covered real authentication, capability/tenant scope, restaurant/outlet persistence and parent scoping, denial cases, context options, role/capability changes, session revocation, and selected audit/fixture relationship behavior.

The runner verified the internal-only network, no published DB ports, task ownership, and absence of source/host/Docker-socket mounts. Its `finally` path removed only its claimed containers, network, volume, and runner image after owner checks; it then verified every named task resource absent. A post-run `docker ps -a`, `docker network ls`, and `docker volume ls` confirmed the pre-existing BuildKit/Redis containers and unrelated volumes remained. Runner output contained a standalone `System.Management.Automation.RemoteException` line between Jest's passing summary and successful runner completion; the command exited 0 and the cleanup verification completed.

## Browser topology and harness assessment

Repository inspection found:

- No repository-managed Playwright, Cypress, WebDriver, or Puppeteer dependency or authenticated administration browser harness.
- Existing Angular/Karma component tests, backend Jest tests, and an available Chrome Headless browser; these are not an authenticated end-to-end harness.
- The Prompt 085 Compose topology contains only PostgreSQL and a Jest runner. It does not host the API, Angular application, browser runner, or reusable synthetic least-privilege identities.
- The existing Prompt 085 runner asserts exactly two containers on its isolated network and enforces no published ports. Its ownership/cleanup rules do not cover additional API, frontend, or browser resources.
- The other inspected Compose definitions are not safe replacements: Prompt 080 publishes PostgreSQL to loopback and has a persistent named volume; Prompt 050 publishes PostgreSQL to loopback and has persistent database storage; the platform Compose file likewise uses persistent PostgreSQL storage and publishes its DB port to loopback. They do not provide an Angular/browser test service.

No browser dependency, lockfile, app topology, test-only authentication bypass, or test fixture was added. Extending the current runner's resource/cleanup boundary and provisioning real least-privilege identities would require a separately designed and verified private app/browser topology. The other existing Compose topologies publish database ports and/or retain persistent data, so they do not satisfy this task's isolation requirements. A safe browser topology could not be established from the existing validated stack during this run; browser work stopped without weakening runner guards. A future browser prompt should add API, frontend, and browser services only on a task-owned private network, keep the database unpublished, use real login/authorization and synthetic data, and extend ownership-checked cleanup before execution.

### Authenticated browser acceptance matrix

All outcomes below are browser acceptance outcomes. API/runtime or component-test evidence is not counted as a browser pass.

| # | Acceptance case | Result | Evidence / limitation |
|---:|---|---|---|
| 1 | Login and access restaurant administration | **BLOCKED** | No safe API/frontend/browser topology or authenticated E2E harness. |
| 2 | API-backed restaurant and outlet lists | **BLOCKED** | No authenticated browser session; runtime/API evidence is not browser evidence. |
| 3 | Persisted restaurant and outlet detail forms | **BLOCKED** | The focused Angular suite passed, but no real browser application session was available. |
| 4 | Creation followed by navigation/reload | **BLOCKED** | No database-backed browser journey. |
| 5 | Updates followed by navigation/reload | **BLOCKED** | No database-backed browser journey. |
| 6 | Pagination and record totals | **BLOCKED** | No authenticated browser journey. |
| 7 | Empty successful responses | **BLOCKED** | Component-level behavior is not browser acceptance. |
| 8 | API error handling without a misleading empty state | **BLOCKED** | Component-level behavior is not browser acceptance. |
| 9 | Invalid-input validation | **BLOCKED** | No browser form validation run. |
| 10 | Unauthorized-operation denial | **BLOCKED** | Selected API/runtime denials passed; no browser denial flow was exercised. |
| 11 | Permitted context switching without cross-tenant leakage | **BLOCKED** | Runtime/API scope cases passed; no authenticated browser context switch was exercised. |
| 12 | Persisted parent relationships and required audit records | **BLOCKED** | Runtime/API persistence and audit checks passed where covered; no browser journey was run. |

## Regression verification

All commands below ran from the repository root on Windows.

| Check | Command | Exit | Result |
|---|---|---:|---|
| Focused Angular administration tests | `npm test -- --watch=false --browsers=ChromeHeadless --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts` | 0 | Chrome Headless 156.0.0.0; **16 passed, 0 failed**. Matches the Prompt 098 baseline of 16 passing tests. |
| Backend tenancy/API regression | `npm run server:test -- --runTestsByPath server/tests/unit/tenancy.use-cases.test.ts server/tests/unit/restaurant-admin.validation.test.ts server/tests/unit/restaurant-admin.use-cases.test.ts server/tests/integration/tenancy.routes.test.ts server/tests/integration/restaurant-admin.routes.test.ts server/tests/integration/auth-context.postgres.runtime.test.ts` | 0 | **5 suites passed, 1 skipped; 19 tests passed, 9 skipped.** The skipped auth-context suite is gated here and was separately executed with 9/9 passing in the isolated PostgreSQL runtime above. |
| Backend TypeScript/spec check | `npx tsc -p server/tsconfig.spec.json --noEmit` | 0 | Passed; no diagnostics emitted. |
| Backend build | `npm run server:build` | 0 | Passed. |
| Frontend build | `npm run build:client` | 0 | Passed. Existing warnings: initial bundle 881.00 kB exceeded the 500.00 kB budget by 381.00 kB; POS, inventory, online-ordering, and orders component style budgets also exceeded their 5.00 kB budgets. |
| Diff whitespace check | `git diff --check` | 0 | No whitespace errors. |

The npm test invocation emitted an informational npm update notice. No full Angular or full backend suite, authenticated browser suite, deployment, or production runtime check was run.

## Files changed

- [CORE-APPLICATION-COMPLETION-ROADMAP.md](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md) — replaced the stale Prompt 098 Docker blocker with Prompt 099 runtime/regression evidence and retained the specific browser acceptance gap.
- [BATCH-TRACKER.md](../ai-workflow/BATCH-TRACKER.md) — recorded this directly supplied Prompt 099 as `REPORT_READY`, linked this report, and left review/acceptance and Batch 01 closure pending.
- This report — records current runtime, regression, browser, and preservation evidence.

No application source, tests, dependencies, lockfiles, Docker configuration, Docker settings, or database migrations were changed.

## CORE-01 status and next action

**CORE-01: PARTIALLY ACCEPTED / PARTIAL.** The isolated runtime, migration, focused Angular, backend regression, TypeScript/spec check, and builds passed. Authenticated browser acceptance remains outstanding, and the database-free backend command has nine gated tests skipped (separately passed in the isolated runtime suite). Therefore CORE-01 does not meet the prompt's acceptance condition and must not be marked accepted.

Recommended next prompt: design, implement, and execute a minimal authenticated browser harness on a disposable private API/frontend/browser topology, with real authorization, synthetic least-privilege identities, no published database port, and ownership-checked cleanup. Do not start that follow-up or other feature work until separately authorized.
