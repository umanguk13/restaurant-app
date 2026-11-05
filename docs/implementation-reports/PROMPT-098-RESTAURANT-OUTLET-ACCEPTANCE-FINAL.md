# Prompt 098 — Restore Isolated Runtime & Complete Restaurant/Outlet Acceptance

## Final status

**PARTIAL**

Prompt 098 completed the requested database-free regression checks and diagnosed the Docker availability blocker. Docker Desktop is installed but stopped. Its Linux engine and the default Docker endpoint are unavailable, and user confirmation that the Linux engine is healthy is still pending. The isolated PostgreSQL runtime and authenticated browser acceptance were therefore **NOT RUN**. CORE-01 remains partially accepted.

## 1. Prompt identifier

Selected **PROMPT-098**.

The existing tracker lists 098 only as a provisional “Definition pending” Batch 01 slot; it explicitly says the slot is not a saved prompt or authorization. Repository searches found no actual Prompt 098 execution report or prompt artifact. Prompt 098 is therefore unused by an actual execution artifact. No historical report was overwritten or renamed.

## 2. Initial repository state and preservation

- Initial branch: `main`
- Initial revision: `c71413f7644e1110b88be69b92ea6415c8b63a53`
- Initial worktree: extensively dirty, with modified tracked files and numerous untracked files/directories already present.
- Initial staging area: empty.

All pre-existing user work was preserved. No reset, clean, stash, discard, stage, commit, push, Docker prune, Docker data deletion, context switch, or change/removal of existing containers was performed.

## 3. Docker diagnosis and recovery boundary

Read-only diagnostics found:

| Check | Result |
|---|---|
| `docker version` | Exit **1**. Docker CLI 29.8.1 is available; client reports context `desktop-linux`; daemon request fails because `npipe:////./pipe/dockerDesktopLinuxEngine` does not exist. |
| `docker info` | Exit **1**. Client/plugin information is available; no server information because the Linux engine pipe is absent. |
| `docker context ls` | Exit **0**. `desktop-linux` is selected and points at `npipe:////./pipe/dockerDesktopLinuxEngine`; `default` points at `npipe:////./pipe/docker_engine`. |
| `docker context show` | Exit **0**; selected context is `desktop-linux`. |
| `docker ps` | Exit **1**; the selected daemon pipe is unavailable. |
| `docker desktop status` | Exit **1**; Docker CLI reports it could not retrieve status because Docker Desktop is not running and suggests `docker desktop start`. |
| `docker context inspect desktop-linux` | Exit **0**; confirms the configured Docker Desktop Linux endpoint. |
| `docker --context default version` | Exit **1**; the default `docker_engine` pipe is also absent. |
| Named-pipe existence check | `dockerDesktopLinuxEngine=False`; `docker_engine=False`. |
| Docker Desktop installation | Found at `%LOCALAPPDATA%\\Programs\\DockerDesktop\\Docker Desktop.exe`. |
| Docker Desktop/backend processes | No Docker Desktop/backend process found. The observed `docker` process was the CLI invoked for diagnostics. |
| Docker services | No `com.docker.service` or `Docker` service was returned by the read-only service query. |
| Current-user administrator role | **False** (`UNSTOPPABLE\\umang`). |
| `DOCKER_*` environment variables | None returned. |

**Root cause supported by evidence:** Docker Desktop is installed but not running. This is not a wrong selected context: the configured `desktop-linux` endpoint is the intended Docker Desktop endpoint, but its pipe is absent. The default context is not a usable alternative because its separate Windows-engine pipe is absent too.

Because the current account is not an administrator, the Docker service is unavailable, and starting Docker could resume existing user containers that could not be inspected while the daemon was down, this run did not start Docker Desktop or invoke a context change. The user selected the recovery action “I will start Docker Desktop manually and confirm when its Linux engine is healthy.” That confirmation has not yet been received. **Required action:** user starts Docker Desktop through the normal interactive application and confirms that its Linux engine reports healthy. No Docker resource or settings modification is needed or authorized.

## 4. Isolated PostgreSQL runtime

The prescribed command was **NOT RUN in Prompt 098** because the prompt requires the Linux engine be confirmed healthy before execution, and that confirmation is pending:

`.\scripts\run-prompt085-runtime.ps1 -Execute -AuthContext`

Consequently, this prompt has no new observations for container ownership, database identity, initial schema, migration execution, runtime test counts, or cleanup. No PostgreSQL resources, migrations, or fixtures were created by Prompt 098; there were no Prompt 098 resources to clean up. No shared, production, fallback, or host database was contacted.

The Prompt 085 source and guards were inspected. They require opt-in, refuse reuse of named task resources, check task Compose labels/private network/no published database ports, verify the independently observed PostgreSQL identity, require an empty public schema before migration, run the auth-context test suite, and perform ownership-checked cleanup. These are existing protections, **not Prompt 098 runtime results**.

Historical (not rerun) evidence: Prompts 095 and 096 report a prior isolated PostgreSQL run with all 36 migrations and 9/9 auth-context runtime tests. Those results do not substitute for the requested fresh Prompt 098 run.

## 5. Browser harness assessment and acceptance

### Existing tooling

Inspection of the root package manifest, Angular CLI/Karma configuration, and repository file patterns found no repository-managed Playwright, Cypress, WebDriver, or Puppeteer dependency/configuration or reusable authenticated administration browser fixture. The configured frontend tests are Angular/Karma component tests. Existing package scripts start application processes separately; Prompt 085 Compose contains only PostgreSQL and a Jest runner, not API/frontend/browser services.

Host versions observed in this environment: Node.js `v24.22.1`, npm `11.5.2`, and Chrome Headless `156.0.0.0`. The manifest supports Node.js `>=18`. A minimal Playwright approach is a viable candidate, but this prompt did not add/install it: the database-backed app topology and identity fixture flow cannot be safely exercised or validated until the disposable Docker environment is healthy. No lockfile or dependency manifest was changed.

### Candidate safe design (not implemented or run)

Once Docker is available, the maintainable private topology is a task-owned extension of the disposable runtime: PostgreSQL plus API, frontend serving, and Playwright browser runner attached only to a dedicated internal network; the browser drives the real login and application routes using generated synthetic least-privilege identities; the app uses the existing auth/capability/tenant APIs. The browser verifies persisted rows/audit and parent IDs using a private task runner. No database port is published. Setup must retain the Prompt 085 owner/identity checks and cleanup gates; no test-only login or auth bypass is acceptable. This topology was not added because safe runtime execution is blocked and its container behavior cannot be validated in this environment.

### Prompt 098 browser matrix

All rows below are **NOT RUN** in Prompt 098 because the disposable app/database topology was unavailable. Earlier API and component-test evidence is historical and does not convert a browser check to PASS.

| # | Acceptance requirement | Prompt 098 result | Evidence / limitation |
|---|---|---|---|
| 1 | Login and access restaurant administration | NOT RUN | No safe test app/browser topology. |
| 2 | Restaurant/outlet lists show API-backed data | NOT RUN | No authenticated browser session. |
| 3 | Restaurant/outlet detail forms load persisted values | NOT RUN | Component tests pass, but no browser acceptance. |
| 4 | Create persists after navigation/reload | NOT RUN | No database-backed browser journey. |
| 5 | Update persists after navigation/reload | NOT RUN | No database-backed browser journey. |
| 6 | Pagination shows expected records and totals | NOT RUN | No browser acceptance. |
| 7 | Empty successful results show correct empty state | NOT RUN | Covered at component level in focused Angular suite, not browser. |
| 8 | API errors show error state, not misleading empty state | NOT RUN | Covered at component level in focused Angular suite, not browser. |
| 9 | Invalid input receives appropriate validation feedback | NOT RUN | No browser acceptance. |
| 10 | Unauthorized operation is denied | NOT RUN | Database-free API tests pass; authenticated browser denial not exercised. |
| 11 | Permitted context switching does not leak tenant/workspace data | NOT RUN | Database-free tests pass; browser context switching not exercised. |
| 12 | Parent relationships and required audit records persist | NOT RUN | Historical isolated runtime evidence exists; no fresh Prompt 098 database run. |

## 6. Regression verification (Prompt 098)

All commands below were run from the repository root on Windows. Exit codes and outcomes are from this prompt.

### Expanded Angular administration tests

Command:

`npm test -- --watch=false --browsers=ChromeHeadless --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts`

- Exit **0**
- Chrome Headless 156.0.0.0 (Windows 10)
- **16 passed, 0 failed**
- Karma logged that ChromeHeadless exceeded the 2-second shutdown timeout and sent SIGKILL after reporting all 16 tests successful; this did not change the test command's exit code.

### Backend tenancy/API regression

Command:

`npm run server:test -- --runTestsByPath server/tests/unit/tenancy.use-cases.test.ts server/tests/unit/restaurant-admin.validation.test.ts server/tests/unit/restaurant-admin.use-cases.test.ts server/tests/integration/tenancy.routes.test.ts server/tests/integration/restaurant-admin.routes.test.ts server/tests/integration/auth-context.postgres.runtime.test.ts`

- Exit **0**
- Jest: **5 suites passed, 1 suite skipped**
- **19 tests passed, 9 skipped**
- The skipped suite is the opt-in PostgreSQL auth-context runtime suite; it was not run as a database pass.

### Backend TypeScript/spec check

Command: `npx tsc -p server/tsconfig.spec.json --noEmit`

- Exit **0**

### Backend build

Command: `npm run server:build`

- Exit **0**

### Frontend build

Command: `npm run build:client`

- Exit **0**
- Existing bundle/style budget warnings were emitted, including initial bundle `881.00 kB` against `500.00 kB` warning budget and component style warnings. No warning was represented as a build failure.

### Diff check

Command: `git diff --check`

- Exit **0**
- Git printed LF-to-CRLF working-copy warnings for unrelated pre-existing tracked client files; no whitespace errors were reported.

## 7. Roadmap and CORE-01

Updated [CORE-APPLICATION-COMPLETION-ROADMAP.md](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md) with Prompt 098's actual evidence:

- The focused Angular admin suite passed `16/16`.
- Backend focused regression passed 19 tests; 9 PostgreSQL-gated tests were skipped.
- Backend spec type-check and backend/frontend builds passed.
- Docker Desktop was diagnosed as installed but stopped; user startup/health confirmation is pending.
- Fresh PostgreSQL runtime and authenticated browser acceptance remain outstanding.

**CORE-01 status: PARTIALLY ACCEPTED / PARTIAL.** Do not mark accepted until the fresh isolated runtime and required authenticated browser acceptance complete successfully.

The existing P0/P1/P2 product scope remains unchanged. No catalog, branding, migration, workforce, or aggregator feature implementation was started.

## 8. Files changed

- [CORE-APPLICATION-COMPLETION-ROADMAP.md](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md) — updated CORE-01, regression evidence, blocker/root-cause, and next action.
- [PROMPT-098-RESTAURANT-OUTLET-ACCEPTANCE-FINAL.md](./PROMPT-098-RESTAURANT-OUTLET-ACCEPTANCE-FINAL.md) — this report.

No source code, tests, dependency manifests, lockfiles, Compose definitions, Docker resources, or application behavior were changed in Prompt 098.

## 9. Remaining limitations and next action

1. **Docker recovery is pending user interaction.** Start Docker Desktop using its normal UI, wait until the Linux engine is healthy, then confirm readiness. Do not switch contexts, prune resources, or delete containers.
2. After confirmation, rerun `.\scripts\run-prompt085-runtime.ps1 -Execute -AuthContext`; report independently verified identity, schema/migration state, runtime counts, private network/ports, and ownership-checked cleanup.
3. Establish the minimal private authenticated browser harness only after safe runtime availability is verified; then execute the complete 12-item matrix using real login/auth, synthetic identities, and persisted database/audit checks.
4. Keep CORE-01 partial until those checks pass. No production deployment, production readiness, or live aggregator connectivity is claimed.

