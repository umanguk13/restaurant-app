# Prompt 100 — Authenticated Restaurant/Outlet Browser Acceptance

## Final status

**PARTIAL — TECHNICAL BROWSER CRITERIA VERIFIED; FORMAL ACCEPTANCE PENDING**

The final isolated authenticated browser run passed **12/12**, all 36 exact migration names matched, and a separate read-only cleanup verifier reported **PASS** with zero inventory discrepancies. A second disposable PostgreSQL auth-context regression passed **9/9**. The browser and cleanup evidence meets the technical condition in the resumed task, but no attributable ChatGPT review or user acceptance decision has been recorded. Accordingly, CORE-01 and the tracker remain pending formal acceptance; this generated report is not approval.

Initial inspection found this pre-existing in-progress design report and untracked Prompt 100 harness files, conflicting with the tracker's provisional "Definition pending" row. The user explicitly approved **"Resume the existing Prompt 100 work; inspect, preserve and complete it"** on 2026-11-02, and approved continuation and a new exact Docker baseline after the recorded discrepancies. Identifier 100 is retained for this same task; no second prompt number or batch approval is implied.

## Recorded architecture and security boundaries

The executed runtime was a disposable four-service Docker Compose project:

| Service | Purpose | Connectivity and security boundary |
|---|---|---|
| PostgreSQL | Fresh test-only database and volume | Connected only to the project network; no host port publishing. |
| API | Existing production application Dockerfile, real auth/authorization, repository migrations | Connected only to the project network; uses only the generated database credentials and test-only JWT secrets. |
| Frontend | Production Angular build served by Nginx | Connected only to the project network; serves same-origin `/api/v1` through an Nginx proxy to the API service. |
| Browser runner | Playwright Chromium and test/fixture code | Connected only to the project network; no host ports, source/data mounts, Docker socket, privileged mode, or authentication bypass. |

The inspected bridge was task-named, labelled with the Prompt 100 purpose, project, and run identity, and configured `internal: true`. All four containers were attached only to that bridge, none published host ports or ran privileged, and none had host bind mounts or Docker-socket mounts. PostgreSQL alone used a new labelled local volume without driver options. The browser used a read-only root filesystem and `/tmp` tmpfs, dropped all capabilities, and set `no-new-privileges`. Browser requests reached the frontend by private service DNS and its same-origin `/api/v1` proxy reached the API.

Before API startup the runner verified an empty `public` schema and recorded the PostgreSQL identity inside the database container. The API's existing startup migration runner applied the deployed registry; both the host-side check and the browser-side database connection independently verified the same identity and all **36/36 exact migration names**, not just the count. The browser-side check occurred before fixture creation.

Only synthetic accounts were created after verification: an organization-scoped administrator, an outlet-scoped read-only user, and an administrator in a separate synthetic organization. Their roles use existing permission catalog entries and the application's real login, session, capability, and tenant authorization paths. Per-run passwords and DB/JWT secrets remained inside the test process/containers and browser tmpfs; no credential, authorization header, browser storage state, HAR, or trace was exported.

The execution script refused name collisions and checked ownership labels, exact baseline inventory, service/network membership, ports, privilege, and mounts before execution. Its cleanup removed only resources verified as owned by the invocation. A separate verifier then re-read Docker inventory and ownership labels and compared exact container IDs/states, network IDs/names, volume names, image IDs, and image tags with the approved baseline.

Identity, isolation, ownership, and preservation failures remain hard failures. No shared/fallback/production database or unrelated Docker resource was intentionally used or removed.

## Initial repository state

- Branch `main`; revision `c71413f7644e1110b88be69b92ea6415c8b63a53`.
- `git status --short`: 25 modified tracked paths and extensive untracked work, including the existing harness and this design report. `git diff --cached --stat`: empty staging area.
- Docker CLI/engine 29.8.1; Desktop 4.93.0; current `desktop-linux` context. Read-only container/network/volume/image inventory completed before provisioning. Existing BuildKit container running; Redis container stopped; three standard networks and existing named/anonymous volumes/images preserved.
- No stage, commit, reset, clean, stash or discard authorized or performed.

## Authenticated browser acceptance matrix

The final run [`c7c05804551e4a9aa189f149bd34a551`](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/) used Playwright Chromium against the real Angular frontend, API, and disposable PostgreSQL database. The [browser output](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/browser-output.txt) and [machine-readable results](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/results.json) record **12 passed, 0 failed, 0 skipped, 0 flaky**.

| # | Case | Result and bounded evidence |
|---:|---|---|
| 1 | Login and restaurant administration | **PASS** — real administrator login, authorized workspace, restaurant list. |
| 2 | API-backed restaurant and outlet lists | **PASS** — observed successful API responses and scoped records. |
| 3 | Persisted detail forms | **PASS** — restaurant and outlet fields matched persisted values. |
| 4 | Create, navigate, and reload | **PASS** — restaurant and outlet creation returned 201 and both survived reload. |
| 5 | Update, navigate, and reload | **PASS** — both updates returned 200 and persisted. |
| 6 | Pagination and totals | **PASS** — restaurant and outlet pages, totals, and page contents were checked. |
| 7 | Empty successful responses | **PASS** — authorized empty restaurant and outlet scopes showed the correct empty states. |
| 8 | API failure | **PASS** — an intentionally aborted real list request produced an error rather than a misleading empty state for both entities; this is fault injection, not a successful API mock. |
| 9 | Invalid input | **PASS** — both creates returned 400, showed errors, and inserted no invalid records. |
| 10 | Unauthorized operation | **PASS** — the outlet-scoped read-only user saw the permission boundary; the create request returned 403 and inserted no record. |
| 11 | Context switching and tenant isolation | **PASS** — authorized context changes did not retain foreign data; foreign reads and writes returned 403, attempted reparenting returned 400, and persisted parents/names were unchanged. Foreign-read requests were directed to foreign IDs in the browser, but the API responses were real. The read redirect was removed before write checks, which also asserted the response paths. |
| 12 | Parent relationships and audit | **PASS** — database readback verified the expected parent IDs and successful create/update audit events, actor, and scope. |

Two representative [list](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/01-authenticated-restaurant-list.png) and [created-detail](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/04-created-restaurant-detail.png) screenshots mask the profile identifier at capture. Browser acceptance is distinct from unit, API, or component tests and is bounded to these cases.

## Harness decisions and files changed

- Resume existing isolated browser package (`@playwright/test` 1.56.1, matched Playwright Chromium image; `pg` and `bcryptjs` for disposable fixtures only). No root dependency/lockfile change. Karma remains the existing Angular component runner, not browser acceptance.
- Check ownership, mounts, private network and absence of ports before starting each application container; independently verify the empty PostgreSQL identity before starting the API/migrations.
- Each execution has a fresh ownership UUID and separate evidence subdirectory. Save JSON/list browser output and sanitized identity/migration/role metadata even on test failure; never export credentials, fixture secrets, storage state, HAR or traces (which can contain authorization headers).
- Cover both entity types for persistence, paging, empty/error and invalid-input cases. Case 08 deliberately aborts only the list request in the real authenticated browser to exercise the network-failure UI; it is fault injection, not a mock successful API response.
- Fixture passwords and DB/JWT secrets are per-run generated, confined to process/container environment and browser tmpfs; no permanent identities or auth bypass.
- [Compose topology](../../infrastructure/docker/docker-compose.prompt100-browser.yml) uses run-unique API, frontend, and browser image tags so the older pre-existing browser image is not overwritten or removed.
- [Browser runner](../../scripts/run-prompt100-browser.ps1) pins the approved `desktop-linux` baseline, verifies exact inventories and ownership, records sanitized topology and identity, compares all migration names, and uses the supported Compose creation flags.
- [Fixture setup](../../infrastructure/browser-tests/tests/global-setup.cjs), [migration verifier](../../infrastructure/browser-tests/migration-verification.cjs), and its [unit tests](../../infrastructure/browser-tests/tests/migration-verification.test.cjs) verify identity and the deployed migration set before creating synthetic fixtures.
- [Playwright acceptance tests](../../infrastructure/browser-tests/tests/restaurant-outlet.acceptance.spec.cjs) wait for enabled context selectors, remove the foreign-read route before write checks, and assert the actual response paths for cross-scope writes/reparenting; [Playwright configuration](../../infrastructure/browser-tests/playwright.config.cjs) disables automatic failure screenshots and the two selected screenshots mask the identifier.
- [Safety tests](../../scripts/test-prompt100-safety.ps1) exercise mocked inventory, ownership, network, port, mount, privilege, and evidence-shape guards; [independent cleanup verifier](../../scripts/verify-prompt100-cleanup.ps1) performs read-only post-run inventory/label checks and can save separately named verification evidence.
- The existing browser package/lockfile, browser and frontend Dockerfiles, and Nginx configuration were retained; no root dependency manifest, product source, migration, or aggregator behavior was changed for this task. The [roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md), [batch tracker](../ai-workflow/BATCH-TRACKER.md), this report, and the linked sanitized evidence record the outcome. Their parent directories were already untracked; newly created task files also remain untracked.

## Interrupted first attempt and explicit fresh-baseline approval

Execution `17e832bb094c4ece8104be170b8dbfab` stopped before API startup because Docker Compose v5.5.1 rejects `create --no-deps`. Its new empty PostgreSQL database identity was verified; migrations and browser tests were not run. All exact Prompt 100 resources were removed after run-owner checks, but the preservation gate correctly failed: pre-existing images had disappeared. Independent `docker image inspect` confirmed that discrepancy. No missing-resource condition was silently converted into a pass.

The user confirmed **"Yes, I changed or cleaned Docker images; authorize a fresh baseline and retry after cleanup"**. No further browser provisioning occurred before that confirmation. The independently started Prompt 085 regression reported 9/9 tests and its own cleanup. A fresh read-only baseline then showed the same two containers (BuildKit running, Redis exited), three standard networks, 13 existing volumes, and three image IDs. The first run's failed image-inventory check remains preserved; the original image inventory was not unchanged.

Compatibility fix: use supported `compose create --no-build --no-recreate`, inspect before starting, and retain configured JSON/list reporters. No safety gate was removed.

After Docker Desktop was restarted later, the previously recorded network ID `6e17f9ddae7b` was absent, the default bridge had ID `a7675583c70f`, and an older `restaurant-prompt100-browser:local` image was present. This was investigated rather than passed as preservation. The user explicitly approved a new exact baseline and run-unique image tags, preserving that older image. The [approved 2026-11-03 baseline](evidence/PROMPT-100/approved-baseline-27eec5f3ba674c3bacd64eb33d1b372b.json) records `PreservedPriorBaseline: false`, two containers, three networks, 13 volumes, and four image IDs/tags. Every successful run rechecked this baseline before provisioning and after cleanup.

## Execution history and failures retained

| Run | Outcome | Evidence / limitation |
|---|---|---|
| [`17e832bb094c4ece8104be170b8dbfab`](evidence/PROMPT-100/17e832bb094c4ece8104be170b8dbfab/runtime.json) | Provisioning failed before API startup | Compose rejected `create --no-deps`; no migration or browser test ran. Task resources were removed, but the pre-existing image preservation gate failed. |
| [`76baf92edf994bd1926017a5a04cba43`](evidence/PROMPT-100/76baf92edf994bd1926017a5a04cba43/) | **0/12 passed, 12 failed** | Browser evidence export also failed because the expected source path was absent. Its recorded before/after inventories matched only the fields then captured; this is not the later exact-baseline verification. |
| [`b91036b95d09472e8e29b027fcd47aef`](evidence/PROMPT-100/b91036b95d09472e8e29b027fcd47aef/) | **1/12 passed, 11 failed** | Context navigation failed in the recorded run and evidence export also failed due to a PowerShell `ChildPath` array conversion. Its historical inventory did not include image-tag evidence. |
| [`ad3c8891cf4b4deb954557a3260799fd`](evidence/PROMPT-100/ad3c8891cf4b4deb954557a3260799fd/) | **12/12 reported passed** | Separate [cleanup verification](evidence/PROMPT-100/ad3c8891cf4b4deb954557a3260799fd/cleanup-verification.json) passed against the newly approved baseline. Screenshots were redacted after capture. Its `runtime.json` has an earlier PowerShell migration-array wrapper; its `database.json` has plain arrays. The later case-11 coverage correction below supersedes its outlet-reparent evidence. |
| [`12b01a04a2ed4452aeb95589b1181b81`](evidence/PROMPT-100/12b01a04a2ed4452aeb95589b1181b81/) | **12/12 reported passed** | Recorded topology and plain migration arrays, masked screenshots at capture, and passed independent cleanup. The later case-11 coverage correction below supersedes its outlet-reparent evidence. |
| [`c7c05804551e4a9aa189f149bd34a551`](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/) | **12/12 passed** | Corrected case 11 verified the actual write paths and unchanged parents; topology, migration, sanitized evidence, and separate cleanup verification all passed. |

Review after the first two 12/12 runs found that case 11 left its foreign-outlet read redirect active during a later outlet-reparent attempt. The reported status alone therefore did not establish the intended target for that attempt. The test now removes the route before all write checks and asserts each response path; the complete matrix was rerun on a newly verified disposable topology. The earlier 12/12 results are retained as historical, not used as proof of that corrected assertion.

## PostgreSQL identity, isolation, and cleanup evidence

The final browser run independently observed database `restaurant_prompt100_acceptance`, user `prompt100_runtime`, PostgreSQL `server_version_num` **180006**, system identifier `7703832410796056615`, and private address `172.18.0.2:5432`. The browser connection observed the same identity. The empty initial schema, exact 36 migration names, and synthetic role/permission scopes are recorded in [database.json](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/database.json); inspected container, network, volume, image, port, mount, and privilege properties are in [runtime.json](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/runtime.json).

The final independent [cleanup verification](evidence/PROMPT-100/c7c05804551e4a9aa189f149bd34a551/cleanup-verification.json) reports no run-owned containers, networks, volumes, or images and **zero differences** from the approved baseline, including the preserved older browser image. Separate [pre-regression](evidence/PROMPT-100/12b01a04a2ed4452aeb95589b1181b81/pre-regression-inventory.json), [post-regression](evidence/PROMPT-100/12b01a04a2ed4452aeb95589b1181b81/post-regression-inventory.json), and [pre-correction](evidence/PROMPT-100/12b01a04a2ed4452aeb95589b1181b81/final-inventory.json) inventory checks also passed with zero differences. These results do not retroactively convert either earlier baseline discrepancy into a pass.

The focused Prompt 085 auth-context regression used a separately verified disposable database `restaurant_prompt085_claim_fencing`, user `prompt085_runtime`, PostgreSQL **180006**, system identifier `7703827584984100903`, and private address `172.18.0.2:5432`. Its schema was initially empty, all **36/36** migrations applied, and its own owner-checked cleanup reported the exact task resources absent. The independently compared Prompt 100 approved inventory also matched after this regression. No aggregator runtime suite or provider behavior was exercised.

## Commands, environment, and regression results

Commands ran from the repository root on Windows, PowerShell **5.1.26100.9818**, host Node **24.22.1**, npm **11.5.2**, Docker client/server **29.8.1**, Compose **5.5.1**, and context `desktop-linux`. The browser package uses Playwright **1.56.1**; Angular component tests used Chrome Headless **156.0.0.0**. No credentials were included in the commands or exported evidence.

The same browser command was executed for each of the three runs reporting 12/12; each exited **0**, with the final run incorporating the case-11 correction described above:

```powershell
powershell.exe -NoProfile -File 'scripts\run-prompt100-browser.ps1' -Execute -BaselineEvidencePath 'docs\implementation-reports\evidence\PROMPT-100\approved-baseline-27eec5f3ba674c3bacd64eb33d1b372b.json'; exit $LASTEXITCODE
```

Independent cleanup verification for the corrected final run exited **0**:

```powershell
powershell.exe -NoProfile -File 'scripts\verify-prompt100-cleanup.ps1' -RunId 'c7c05804551e4a9aa189f149bd34a551' -BaselineEvidencePath 'docs\implementation-reports\evidence\PROMPT-100\approved-baseline-27eec5f3ba674c3bacd64eb33d1b372b.json'; exit $LASTEXITCODE
```

For the earlier run `12b01a04a2ed4452aeb95589b1181b81`, the same verifier also exited **0** with the default evidence name and with `-EvidenceName 'pre-regression-inventory.json'`, `-EvidenceName 'post-regression-inventory.json'`, and `-EvidenceName 'final-inventory.json'`.

The disposable auth-context regression was launched in a process scoped to `desktop-linux`; its output was captured and sanitized before saving. Exit **0**, **1 suite passed, 9 tests passed, 0 failed, 0 skipped**; see [sanitized runtime output](evidence/PROMPT-100/12b01a04a2ed4452aeb95589b1181b81/auth-context-regression.txt).

```powershell
$env:DOCKER_CONTEXT = 'desktop-linux'
powershell.exe -NoProfile -File 'scripts\run-prompt085-runtime.ps1' -Execute -AuthContext
```

Focused Angular administration, context, navigation, and authentication component regression: exit **0**, **42 passed, 0 failed**. The launcher warned that ChromeHeadless required forced termination after tests completed.

```powershell
npm test -- --watch=false --browsers=ChromeHeadless '--include=client\src\app\features\admin\admin.component.spec.ts' '--include=client\src\app\features\admin\restaurant-outlet-admin-api.service.spec.ts' '--include=client\src\app\features\shell\shell.component.spec.ts' '--include=client\src\app\core\services\application-context.service.spec.ts' '--include=client\src\app\core\services\tenant-context.service.spec.ts' '--include=client\src\app\core\services\tenant-context-options.service.spec.ts' '--include=client\src\app\core\services\navigation.service.spec.ts' '--include=client\src\app\core\services\auth.service.spec.ts' '--include=client\src\app\core\guards\application-context.guard.spec.ts'
```

Database-free unit/HTTP regression: exit **0**, **5 suites passed, 1 suite skipped; 19 tests passed, 9 skipped**. The skipped tests are not runtime passes; the same gated auth-context suite separately passed 9/9 on the disposable PostgreSQL runtime above.

```powershell
$env:AUTH_CONTEXT_RUNTIME = '0'
npm run server:test -- --runTestsByPath 'server\tests\unit\tenancy.use-cases.test.ts' 'server\tests\unit\restaurant-admin.validation.test.ts' 'server\tests\unit\restaurant-admin.use-cases.test.ts' 'server\tests\integration\tenancy.routes.test.ts' 'server\tests\integration\restaurant-admin.routes.test.ts' 'server\tests\integration\auth-context.postgres.runtime.test.ts'
```

| Check | Exact command | Exit / result |
|---|---|---|
| Backend spec type-check | `npx tsc -p 'server\tsconfig.spec.json' --noEmit` | **0**; no diagnostics. |
| Migration verifier unit tests | `node --test 'infrastructure\browser-tests\tests\migration-verification.test.cjs'` | **0**; 3 passed, 0 failed, 0 skipped. |
| Docker safety guards | `powershell.exe -NoProfile -File 'scripts\test-prompt100-safety.ps1'` | **0**; mocked inventory, ownership, isolation, ports, mounts, and evidence checks passed. |
| Browser JavaScript syntax | `node --check 'infrastructure\browser-tests\migration-verification.cjs'`; `node --check 'infrastructure\browser-tests\playwright.config.cjs'`; `node --check 'infrastructure\browser-tests\tests\global-setup.cjs'`; `node --check 'infrastructure\browser-tests\tests\restaurant-outlet.acceptance.spec.cjs'` | **0** for each file. |
| Backend build | `npm run server:build -- --outDir 'C:\Users\umang\.copilot\session-state\d5da5cb6-43b1-4a70-b57c-2e06b51475aa\files\prompt100-server-build-20261103'` | **0**. |
| Frontend build | `npm run build:client -- --output-path 'C:\Users\umang\.copilot\session-state\d5da5cb6-43b1-4a70-b57c-2e06b51475aa\files\prompt100-client-build-20261103'` | **0**; initial bundle **881.02 kB** exceeded the 500 kB budget, and four existing component style budgets warned. |
| Tracked Git whitespace | `git --no-pager diff --check` | **0**; Git emitted existing LF-to-CRLF warnings. Untracked files are not covered by this command. |

Both build output directories were verified as session-owned exact paths without reparse points, then removed; existing repository `dist` output was not replaced. A Node-based local document check validated **94** relative links across this report, the roadmap, and the tracker with **0** missing; a separate check of **12** task text files found **0** trailing-whitespace/conflict-marker issues. The three task PowerShell scripts parsed without errors. A scan of **29** saved text evidence files found no JWT, bearer value, synthetic-login, or sensitive-assignment patterns; **23** JSON files parsed, and the final machine-readable results independently reported 12 expected, 0 unexpected, 0 skipped, and 0 flaky.

Final Git inspection found branch `main`, the starting revision unchanged, **25** modified tracked entries, **74** grouped untracked entries from `git status --short`, and an empty staging area. No reset, stash, clean, discard, stage, commit, or push was performed.

## Remaining limitations, roadmap, and stop

- **Formal acceptance remains pending:** the browser criteria and cleanup are technically verified, but no attributable ChatGPT review or user acceptance has been supplied. Batch plan review, batch approval, and batch closure remain separate and pending.
- The first image-inventory failure and later missing-network/replacement-bridge discrepancy remain failures against their earlier baselines. Only the subsequently approved baseline was proven preserved.
- No full Angular/backend suite, full release/security/deployment review, production environment, or external provider integration was tested. The Angular lint script was not run; the workspace has no configured Angular lint target. Existing unsupported hours, service, table, billing, and branding controls remain outside this bounded API workflow.
- CORE-01's roadmap now records the verified browser/cleanup evidence without claiming formal acceptance. The existing Prompt 100 tracker slot is `REPORT_READY`, with review/acceptance pending; no other prompt or feature was started.

Recommended next action: share this report, linked evidence, and relevant diffs for attributable review and explicit user acceptance. Stop here; do not infer batch closure or begin another prompt.
