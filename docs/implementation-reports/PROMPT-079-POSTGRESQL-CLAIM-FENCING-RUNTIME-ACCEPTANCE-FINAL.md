# Prompt 079 — PostgreSQL Aggregator Claim-Fencing Runtime Acceptance

**Final status:** `RUNTIME_BLOCKED_SAFE_DATABASE_UNAVAILABLE`
**Phase A gate:** `PHASE_A_BLOCKED`

## Outcome

The current source still implements claim fencing: each successful claim/reclaim assigns a fresh PostgreSQL UUID, and event success/failure writes are conditional on event ID, restaurant ID, `PROCESSING`, and the active claim UUID. However, required database-backed runtime acceptance could not safely proceed.

The provisioning gate requires an explicitly named disposable database created for this task, with its target and isolation verified before writes. Docker is installed, but the Docker engine could not be reached. A Windows PostgreSQL service (`postgresql-x64-18`) is present, but the service/database identity and whether it is dedicated and isolated could not be verified. No database connection was attempted. Accordingly, no migration or database scenario is claimed as passed.

## Safety and isolation evidence

- Initial `git status` was inspected. The repository already had extensive modified and untracked files; unrelated changes were preserved.
- `docker info --format '{{.ServerVersion}}'` failed because the Docker Desktop Linux engine named pipe was unavailable.
- Safe tool checks found `psql`, `pg_isready`, `createdb`, and `dropdb` unavailable. No database/runtime environment variable names were set; no values or credentials were printed.
- A local Windows PostgreSQL service exists, but its server identity, target database, ownership, shared/developer use, and disposable isolation were not established.
- The existing `server/tests/integration/aggregator.postgres.runtime.test.ts` uses `AGGREGATOR_RUNTIME=1` and defaults to `restaurant_prompt070_aggregator_runtime` if `DB_NAME` is unset. This fallback was not used. Database runtime suites were explicitly disabled with `AGGREGATOR_RUNTIME=0`.
- No connection, database creation, fixture write, migration, drop/truncate, or cleanup action occurred. There is no task-created database to clean up; no existing database was changed.

## Migration 036

Migration 036 remains registered immediately after migration 035 in the current migration runner and adds nullable `claim_id` to `aggregator_external_events`; its down path removes that column. Source inspection confirms these definitions. The following requested observations were **not executed** because the safe-database gate failed:

| Required migration verification | Result |
|---|---|
| Record initial schema and migration state | `NOT_RUN` |
| Apply migrations through supported runner | `NOT_RUN` |
| Confirm nullable `claim_id` on PostgreSQL | `NOT_RUN` |
| Confirm legacy rows remain valid and claimable | `NOT_RUN` |
| Verify migration order 035 then 036 in the live migration ledger | Source order confirmed; live ledger `NOT_RUN` |
| Execute migration 036 down and verify only its column is removed | `NOT_RUN` |
| Reapply migration for remaining scenarios | `NOT_RUN` |

No migration command was run and migration 036 was not applied.

## PostgreSQL scenario outcomes

All seven required runtime scenarios are blocked/not run. No SQL assertion or observed database claim-state transition is reported.

| Scenario | Required PostgreSQL assertion | Result |
|---|---|---|
| A — Normal claim and completion | Claim UUID stored, success with matching UUID sets `SUCCEEDED` and clears claim UUID. | `BLOCKED_SAFE_DATABASE_UNAVAILABLE` |
| B — Concurrent claims | Competing claims produce only one active owner; attempt count/timestamp match the winning claim. | `BLOCKED_SAFE_DATABASE_UNAVAILABLE` |
| C — Stale reclaim and old-worker success | Reclaim changes UUID; old UUID cannot set success; new UUID can. | `BLOCKED_SAFE_DATABASE_UNAVAILABLE` |
| D — Stale reclaim and old-worker failure | Old UUID cannot alter retry state, metadata, or active UUID after reclaim. | `BLOCKED_SAFE_DATABASE_UNAVAILABLE` |
| E — Competing stale recovery | Conditional PostgreSQL updates permit at most one successful reclaim for one stale generation. | `BLOCKED_SAFE_DATABASE_UNAVAILABLE` |
| F — Retry exhaustion | Attempt count remains at limit, terminal state clears claim, stale worker cannot resurrect/overwrite terminal state. | `BLOCKED_SAFE_DATABASE_UNAVAILABLE` |
| G — Event integrity and Orders idempotency | Same identity/bytes deduplicates; changed bytes conflict; existing Orders idempotency remains intact under PostgreSQL. | `BLOCKED_SAFE_DATABASE_UNAVAILABLE` |

DB-free unit tests continue to cover service-level duplicate and changed-byte behavior, old claimant success/failure races in the memory repository, competing recoveries in that test double, retry exhaustion, and repository SQL predicate construction. These are not substitutes for actual database locks/interleavings. Historical PostgreSQL/browser reports were not reused as current evidence.

## Commands run and regression results

Database-free validation was run after confirming `AGGREGATOR_RUNTIME=0`:

| Command | Result |
|---|---|
| `$env:AGGREGATOR_RUNTIME='0'; npm run server:test -- --runTestsByPath server\tests\unit\aggregator-webhooks.test.ts server\tests\unit\aggregator-repository.test.ts server\tests\unit\aggregator-retry-worker.test.ts` | **3 suites passed; 17 tests passed; 0 failed** |
| `$env:AGGREGATOR_RUNTIME='0'; npm run server:test -- --runInBand` | **81 suites passed; 25 skipped; 262 tests passed; 185 skipped; 0 failed**. Runtime-gated PostgreSQL suites were disabled. |
| `npm run server:build` | Passed |
| `git diff --check` | Passed; Git emitted only pre-existing line-ending notices for unrelated client files. |

Focused aggregator tests include duplicate webhook delivery and raw-byte conflict regression coverage. The full backend suite includes existing Orders unit tests, but no new Orders PostgreSQL idempotency assertion was executed.

## Scope, cleanup, and limitations

- No application source, migration, test, configuration, credential, mapping, or worker default was changed for this runtime-acceptance prompt.
- No partner contact, provider endpoint call, or Zomato adapter work occurred.
- No database was provisioned, so cleanup did not apply. No pre-existing database was dropped, truncated, migrated, or otherwise modified.
- Claim UUID fencing limits stale workers from overwriting the event row, but cannot atomically encompass the separate Orders commit. Stable canonical Orders idempotency is still necessary; exactly-once processing is not claimed.
- The raw-body SHA-256 and changed-payload conflict semantics were unchanged.
- Organizational Phase A remains `PHASE_A_BLOCKED`; runtime acceptance does not grant integration or production authorization.

## Recommended next action

Provision an explicitly named, task-dedicated disposable PostgreSQL instance/database with a verifiable server identity and ownership, then rerun migration 036 up/down and scenarios A–G before claiming runtime acceptance.
