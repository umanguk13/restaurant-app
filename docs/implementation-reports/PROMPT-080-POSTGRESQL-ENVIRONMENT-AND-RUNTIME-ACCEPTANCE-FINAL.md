# Prompt 080 — Disposable PostgreSQL Environment Recovery & Runtime Acceptance

**Final status:** `RUNTIME_BLOCKED_SAFE_DATABASE_UNAVAILABLE`
**Organizational Phase A gate:** `PHASE_A_BLOCKED`

## Result

The required isolated disposable database could not be established, so database execution stopped before any connection or write. Docker Desktop's CLI is available, but its engine is not reachable. The running local PostgreSQL service was not used because its ownership, target, and isolation could not be verified. No PostgreSQL claim-fencing runtime acceptance is claimed.

## Worktree and environment inspection

- Inspected Git status before editing. The worktree contained many unrelated modified and untracked application, infrastructure, and documentation files. Those changes were preserved.
- Docker CLI: **available**, version `29.8.1`.
- Docker Compose: **available**, version `v5.5.1`.
- Docker context: `desktop-linux`.
- Docker engine: **unavailable**. `docker info --format '{{.ServerVersion}}'` failed; `docker version` reported that `//./pipe/dockerDesktopLinuxEngine` could not be found.
- PostgreSQL client: `psql (PostgreSQL) 18.6`, at `C:\Program Files\PostgreSQL\18\bin\psql.exe`. `pg_isready`, `createdb`, `dropdb`, and `pg_ctl` are installed in the same directory.
- Local service: `postgresql-x64-18` is running with automatic start. Its database/server ownership and disposable isolation were not verified; it was not contacted or changed.
- `DATABASE_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `AGGREGATOR_RUNTIME` were unset in the process environment when inspected. No secret values were displayed.
- Existing setup: `infrastructure/docker/docker-compose.prompt050.yml` is an app-stack setup, not an isolated aggregator runtime target. No documented Prompt 080 aggregator PostgreSQL provisioning workflow existed.

The Docker engine was checked again after asking the user to start/repair Docker Desktop; it remained unreachable. No privileged service changes or Docker bypass was attempted.

## Target and safety decision

The task-specific target prepared for a future run is:

| Target component | Planned value | Actual state |
|---|---|---|
| Container | `restaurant_prompt080_postgres` | Not created |
| Database | `restaurant_prompt080_claim_fencing` | Not created |
| Database user | `prompt080_runtime` | Not created |
| Host endpoint | `127.0.0.1:55480` | Not listening/verified |
| Data volume | `restaurant_prompt080_claim_fencing_data` | Not created |
| Network | `restaurant_prompt080_isolated` | Not created |

This target is defined only in the new local compose/setup files. It is not a verified connection target or server identity. The prior fallback database `restaurant_prompt070_aggregator_runtime` was not used.

The aggregator PostgreSQL runtime test previously selected that fallback name if `DB_NAME` was missing. The harness now requires the explicit Prompt 080 loopback host, port, database, user, a non-empty test password, and no `DATABASE_URL` when `AGGREGATOR_RUNTIME=1`; after connecting, it checks `current_database()` and `current_user` before creating any fixture. This is a test-safety guard, not evidence of database execution.

## Provisioning workflow prepared

Created:

- `infrastructure/docker/docker-compose.prompt080-aggregator.yml` — PostgreSQL-only container, loopback-only host binding, test-specific names, internal network, named volume, test-only password supplied at runtime, and no application/production data mounts.
- `docs/integrations/zomato/POSTGRESQL-CLAIM-FENCING-RUNTIME-SETUP.md` — preflight checks, database/server identity verification, explicit migration and runtime-test opt-in commands, and cleanup restricted to named task resources.

The setup guide requires matching the container metadata/volume/port and the PostgreSQL system identifier observed both inside the container and through the host connection before any migration or fixture write. It also documents that the repository migration runner's `down` command rolls back every applied migration, not only migration 036; do not use it as a selective rollback. The isolated migration-036 down/up verification needs a controlled procedure that preserves and checks other schema state.

The workflow was not executed because Docker engine connectivity is still missing. The runtime suite also does not currently have direct PostgreSQL assertions for all requested scenarios A–F. The existing end-to-end test contains synthetic duplicate delivery, changed-byte conflict, Orders idempotency, and retry behavior, but those do not establish the required concurrent claim-fencing outcomes. The test suite must be extended with explicit database scenarios before a future full acceptance can pass.

## Database work and scenario outcomes

No database connection was attempted, and no database was created or modified. Consequently:

- Initial schema/migration ledger: `NOT_RUN`.
- Migration 036 up, nullable-column/legacy-row/claim UUID verification: `NOT_RUN`.
- Migration 036 down and schema-difference verification: `NOT_RUN`.
- Runtime scenarios A–G (normal claim, concurrent claim, stale old-worker success/failure, competing recovery, retry exhaustion, event integrity/Orders idempotency): `BLOCKED_SAFE_DATABASE_UNAVAILABLE`.
- Cleanup: no task resources were created, so no cleanup was run. No existing database or service resource was removed or changed.

## Validation and test results

The PostgreSQL runtime suite and migrations were not run. The following DB-free validation was run for Prompt 080:

| Command/check | Result |
|---|---|
| `AGGREGATOR_RUNTIME=0 npm run server:test -- --runTestsByPath` with the three aggregator unit files and `server/tests/integration/aggregator.postgres.runtime.test.ts` | **3 suites passed / 17 tests passed; 1 PostgreSQL suite skipped / 5 runtime tests skipped.** |
| `AGGREGATOR_RUNTIME=1 npm run server:test -- --runTestsByPath server\tests\integration\aggregator.postgres.runtime.test.ts` with target variables explicitly removed | Expected nonzero test result; the check confirmed the required Prompt 080 target was rejected before database connection. |
| `AGGREGATOR_RUNTIME=0 npm run server:test -- --runInBand` | **81 suites passed, 25 skipped; 262 tests passed, 185 skipped; 0 failures.** Runtime-gated suites remained disabled. |
| `npm run server:build` | Passed. |
| `docker compose -f infrastructure/docker/docker-compose.prompt080-aggregator.yml config --quiet` with a generated temporary test password in the process environment | Compose configuration parsed; this did not contact the engine or database. |
| Markdown relative-link, final-newline, and whitespace check | Passed for updated/new Prompt 080 documentation. |
| Secret-pattern scan of new compose/setup/report files | No matches. |
| `git diff --check` | Passed; only pre-existing LF/CRLF notices from unrelated client files. |

These checks establish the test-target guard and source/build regression only. They do not run PostgreSQL. The prior Prompt 079 test/build results are historical and are not substituted for Prompt 080 execution.

## Scope and remaining risk

- No Zomato adapter, partner communication, credentials, mapping activation, production configuration, webhook authentication/digest change, Orders lifecycle change, or retry-worker default change was made.
- Organizational Phase A remains `PHASE_A_BLOCKED`.
- Claim fencing remains source/unit-test evidenced only. PostgreSQL lock/interleaving behavior, migration up/down, and runtime claim state remain unverified.
- Event completion and canonical Order commit are separate operations; stable Orders idempotency remains necessary. Exactly-once processing is not claimed.

## Recommended next action

Start or repair Docker Desktop through its supported interface, then rerun the documented Prompt 080 provisioning checks. Only after the exact disposable target is verified should the missing PostgreSQL claim-fencing scenarios and migration 036 down/up checks be added/executed.
