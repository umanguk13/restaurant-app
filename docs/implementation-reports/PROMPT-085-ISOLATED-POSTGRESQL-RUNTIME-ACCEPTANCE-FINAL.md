# Prompt 085 - Isolated PostgreSQL Runtime Test Runner

**Final status:** `RUNTIME_BLOCKED_SAFE_DATABASE_UNAVAILABLE`

**Organizational Phase A gate:** `PHASE_A_BLOCKED`

## Outcome and blocker

A separately opt-in, task-specific container-runner path was authored, including Compose configuration, Linux Dockerfile, provisioning/verification/cleanup orchestration, database target guards and unit tests. **It is not end-to-end validated or usable yet.** Its Linux dependency installation failed before PostgreSQL provisioning, so no server identity was observed, no migrations ran, and no PostgreSQL runtime scenario passed in this prompt.

Docker was responsive: client/server 29.8.1, context `desktop-linux`, Compose v5.5.1. The blocker is a clean Linux dependency install, not Docker engine unavailability or a live PostgreSQL assertion failure:

```text
npm error code EUSAGE
npm error `npm ci` can only install packages when your package.json and package-lock.json
or npm-shrinkwrap.json are in sync.
```

The build used `npm ci --legacy-peer-deps --no-audit --no-fund` and reported missing platform-specific lock entries, including:

- `@napi-rs/nice-linux-x64-musl@1.1.1`
- `@parcel/watcher-linux-x64-musl@2.6.0`
- `@esbuild/linux-x64@0.28.1`

The image build and orchestration exited 1. In accordance with the requested dependency/lockfile stop condition, the existing manifest and lockfile were not regenerated or changed, Windows `node_modules` was not copied, and no unlocked installation or fallback database was substituted.

## Repository implementation reviewed

- Package manager: npm; root `package-lock.json`, lockfile version 3.
- Manifest requirements: Node >=18 and npm >=9. Host versions observed: Node v24.20.0 and npm 11.5.2.
- Existing application Dockerfile uses Node 20 Alpine and `npm ci --legacy-peer-deps`. The task-only Dockerfile uses `node:24-alpine`; the image's Node/npm executable versions were not measured because dependency installation failed. Resolved base digest: `sha256:44fce696f38ba8c987c4db89954051000bbd05ffd8d8659ba15ed4a8602e937f`.
- Backend tests: Jest with ts-jest, Node environment, Supertest, Sequelize and pg, invoked by `npm run server:test`. Server build: `npm run server:build`.
- Sequelize accepts explicit host, port, database, user and password; its shared manager also supports a URL, which this test path deliberately never supplies.
- Migrations are an explicit ordered TypeScript list in `MigrationRunner`, not filesystem discovery. Migration 036 follows 035. `MigrationRunner.down()` rolls back all recorded migrations and is not used by the task runner.
- Read the Prompt 080 setup/Compose configuration, runtime tests, migration 036, migration runner, identity checks and Prompt 082-084 reports. Historical host-forwarding evidence was not represented as a fresh successful environment test.

## Authored topology and safety guarantees

| Property | Task-specific design |
|---|---|
| Compose project | `restaurant-prompt085-aggregator` |
| PostgreSQL container | `restaurant_prompt085_postgres`, `postgres:18-alpine` |
| Database / user | `restaurant_prompt085_claim_fencing` / `prompt085_runtime` |
| Connection target inside runner | `prompt085-postgres:5432` |
| Volume | `restaurant_prompt085_claim_fencing_data`, sole database mount at `/var/lib/postgresql` |
| Network | `restaurant_prompt085_internal`, dedicated bridge with `internal: true` |
| Runner / image | `restaurant_prompt085_runner` / `restaurant-prompt085-runtime:local` |
| Host exposure | No published ports on either service |
| Runner access | Internal network only; no source/host or Docker-socket mounts; read-only root filesystem; temporary `/tmp`; non-root user; dropped capabilities; no privilege escalation |

The build context is allowlisted to the root package manifests and backend source/tests/configuration. It excludes environment files, keys and `node_modules`. Dependency downloads happen during the image build, before database provisioning. Runtime would not need registry access. No application production startup, business behavior, provider capability, partner configuration or retry default was changed.

The existing host target remains exactly `127.0.0.1:55480`, database `restaurant_prompt080_claim_fencing`, user `prompt080_runtime`. It does not depend on the new Compose file or runner. Its target validation was extracted into the shared test helper while retaining the same accepted host environment and database/user preflight.

## Guard and identity chain

The authored orchestration requires `-Execute`, refuses pre-existing task resource names, and generates a random test-only password without printing it. Caller task environment variables are restored afterward.

After a successful build, the intended sequence is:

1. Create PostgreSQL stopped; verify exact Compose project/purpose/service labels, internal network identity, sole task volume, no published ports and no privileged mode before starting it.
2. Wait for health. Query the verified container locally with `pg_control_system()` to obtain its PostgreSQL system identifier, database and user; separately record its network IP and container ID.
3. Create/start the runner idle; verify the exact built image ID, labels, read-only filesystem, absence of host mounts and that only the database and runner are attached to the task network. No Docker socket is exposed to either process.
4. Pass the independently observed identity evidence into the guarded runner. Both `AGGREGATOR_RUNTIME=1` and `AGGREGATOR_CONTAINER_RUNTIME=1` are required, as are exact explicit DB environment variables. A nonempty `DATABASE_URL`, fallback target, missing credential or missing identity evidence is rejected before connection.
5. Before any migration or fixture write, query database/user, `pg_control_system()` identifier, actual server address/port and PostgreSQL version. Require matching observed identifier/IP, port 5432 and PostgreSQL 18.
6. Require an empty public schema. Capture initial migration status through `MigrationRunner.status()`, apply the existing `MigrationRunner.up()` workflow, and require all listed migrations applied with 035 then 036 last.
7. Run the existing runtime Jest suite. Its own before-all database identity and nullable-UUID/migration-ledger preflight still precedes fixture creation.

These resource/identity checks are authored safety gates, **not live results**. In this run only Compose parsing, the missing-execution-opt-in guard, target/identity unit tests and compilation were validated. The build failed before the resource and server checks could execute. Setting verification flags manually is not an approved way to run this path.

## Migration 036 live verification

| Requirement | Actual result |
|---|---|
| Initial schema and ledger observation | Not run; no database provisioned |
| Supported up through 036 after 035 | Not run |
| Nullable UUID column and existing-row validity | Not run |
| Direct down with no active claim | Not run |
| Unrelated schema, ledger and data preservation | Not run |
| Reapply, restored nullable UUID and fresh claim | Not run |

The existing controlled direct-migration test was strengthened without changing production migrations or runner semantics. It now snapshots all public-table columns other than the transient claim column, public indexes/constraints, unrelated table data, event data and the ledger. It requires no active claim, checks that only `claim_id` disappears, and in `finally` queries the actual schema and reapplies 036 if the column is absent, including when down throws after removal. It then checks restoration/preservation and claims a pre-existing received event with a fresh UUID. These assertions compiled but did not execute against PostgreSQL.

## PostgreSQL scenarios A-G

| Scenario | Actual result |
|---|---|
| A - Normal claim/completion | Blocked; 0 live executions |
| B - Concurrent claims | Blocked; 0 live executions |
| C - Stale reclaim / old-worker success | Blocked; 0 live executions |
| D - Stale reclaim / old-worker failure | Blocked; 0 live executions |
| E - Competing stale recovery | Blocked; 0 live executions |
| F - Retry exhaustion / terminal protection | Blocked; 0 live executions |
| G - Duplicate delivery / changed-body conflict | Blocked; 0 live executions |
| G - Canonical Orders idempotency / post-commit recovery | Blocked; 0 live executions |

The existing runtime suite still contains real repository/SQL and canonical Orders assertions. Their presence and successful compilation are not execution evidence. No PostgreSQL Orders idempotency acceptance is claimed.

## Validation commands and counts

Database-free Jest commands below used `AGGREGATOR_RUNTIME=0` and removed `AGGREGATOR_CONTAINER_RUNTIME` from that command's process environment. None reached PostgreSQL.

| Command | Exit | Passed | Failed | Skipped |
|---|---:|---|---|---|
| `npm run server:test -- --runTestsByPath server\tests\unit\aggregator-runtime-target.test.ts server\tests\unit\aggregator-webhooks.test.ts server\tests\unit\aggregator-repository.test.ts server\tests\unit\aggregator-retry-worker.test.ts server\tests\integration\aggregator.postgres.runtime.test.ts` | 0 | 4 suites / 21 tests | 0 | 1 runtime suite / 12 tests |
| `npm run server:test -- --runInBand` (final run) | 0 | 82 suites / 266 tests | 0 | 25 suites / 192 tests |
| `npm run server:test -- --runTestsByPath server\tests\unit\aggregator-runtime-target.test.ts server\tests\integration\aggregator.postgres.runtime.test.ts` (final guard check) | 0 | 1 suite / 4 tests | 0 | 1 runtime suite / 12 tests |
| `npm run server:build` | 0 | Build passed; test counts N/A | 0 build errors | N/A |
| `.\node_modules\.bin\tsc.cmd -p server\tsconfig.spec.json --noEmit` | 0 | Test type-check passed; test counts N/A | 0 reported errors | N/A |
| PowerShell parser API on `scripts\run-prompt085-runtime.ps1` | 0 | Syntax passed | 0 parse errors | N/A |
| `docker compose -f infrastructure\docker\docker-compose.prompt085-aggregator-runtime.yml config --quiet` with temporary test-only password environment | 0 | Compose parsed without printing credentials | 0 | N/A |
| Invocation without `-Execute` | Expected terminating error, caught by validation | Execution guard rejected before Docker operations | 0 unexpected outcomes | N/A |
| `.\scripts\run-prompt085-runtime.ps1 -Execute` | 1 | Build preflight only; no live tests | Linux npm lockfile installation failed | Runtime/migrations not reached |
| `git diff --check` | 0 | Whitespace check passed; existing unrelated LF/CRLF notices | 0 | N/A |

Earlier development checks are not hidden:

- Initial unit invocation encountered a new test's Sequelize-overload mock typing error: 1 suite failed to compile; the other 3 suites / 17 tests passed. The mock was replaced with direct tests of the extracted typed identity assertion.
- The first orchestration syntax check rejected multiline boolean syntax unsupported by Windows PowerShell; it was corrected and parser validation passed.
- The first execution stopped on Windows PowerShell's handling of stderr from a missing-resource inspection before building anything. Resource inspection now explicitly distinguishes not-found from other failures and fails closed for the latter.
- The first full backend run encountered a new schema-snapshot helper's untyped Sequelize query-generator access: 1 suite failed, 82 passed, 24 skipped; 266 tests passed, 180 skipped. It was replaced with safely quoted PostgreSQL identifiers from the catalog. The final full run passed with the counts above.

The PostgreSQL container suite was never invoked with both opt-ins against a live target. Its 12 skipped tests are explicitly not a pass.

## Cleanup and retained build infrastructure

The orchestrator's failure path verified the following were absent, and a separate inspection reconfirmed absence:

- `restaurant_prompt085_postgres`
- `restaurant_prompt085_runner`
- `restaurant_prompt085_internal`
- `restaurant_prompt085_claim_fencing_data`
- `restaurant-prompt085-runtime:local`

No database initialization, migration, fixture write or database cleanup was necessary.

Docker's selected default BuildKit builder automatically bootstrapped during the build. The build log recorded creation of container `buildx_buildkit_default`; inspection recorded ID `0cdad430bb39a390fc86017cffe18573437070a3e39d39be3aa6f7d81bfde466`, mount `buildx_buildkit_default_state`, and image `moby/buildkit:buildx-stable-1`. **That running builder, its state/cache and pulled BuildKit image were retained** because they belong to Docker's shared default-builder infrastructure, not the purpose-labeled database project. The failed-build cache may include downloaded Node/dependency layers and backend build context. No broad prune, default-builder removal or global Docker reconfiguration was performed. Cleanup of that shared build infrastructure requires separate ownership/use review rather than assuming it is safe to remove.

No unrelated Docker containers, volumes or networks, Windows PostgreSQL services, firewall settings, system permissions or Docker contexts were changed. PostgreSQL was not exposed on any host interface.

## Files changed for Prompt 085

Added:

- `infrastructure/docker/Dockerfile.prompt085-runtime`
- `infrastructure/docker/Dockerfile.prompt085-runtime.dockerignore`
- `infrastructure/docker/docker-compose.prompt085-aggregator-runtime.yml`
- `scripts/run-prompt085-runtime.ps1`
- `server/tests/helpers/aggregator-runtime-target.ts`
- `server/tests/helpers/prompt085-runner.ts`
- `server/tests/unit/aggregator-runtime-target.test.ts`
- This final report.

Updated, integrating existing contents:

- `server/tests/integration/aggregator.postgres.runtime.test.ts`
- `docs/integrations/zomato/POSTGRESQL-CLAIM-FENCING-RUNTIME-SETUP.md`

The initial tracked modified-file set remains unchanged. No files were staged, reverted or committed; unrelated pre-existing untracked files were preserved. The pre-existing root package manifest and lockfile were not edited. Generated build outputs are not treated as deliverables.

## Remaining blocker and exact next action

Repair and review the npm lockfile's missing cross-platform package records as a separately scoped dependency-maintenance change. First demonstrate a clean Linux `npm ci --legacy-peer-deps --no-audit --no-fund` using the reviewed manifest/lockfile, then rerun `.\scripts\run-prompt085-runtime.ps1 -Execute` to validate the guarded internal-only topology, migrations and all PostgreSQL scenarios. Do not run the database portion until that build prerequisite succeeds.

Phase A remains `PHASE_A_BLOCKED`. No live Zomato/Swiggy access, provider capability, partner certification or PostgreSQL runtime acceptance is authorized or claimed.
