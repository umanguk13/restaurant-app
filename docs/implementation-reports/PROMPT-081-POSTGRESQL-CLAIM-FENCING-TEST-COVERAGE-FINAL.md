# Prompt 081 — PostgreSQL Claim-Fencing Test Coverage & Safe Execution Readiness

**Final status:** `TEST_COVERAGE_READY_RUNTIME_BLOCKED`
**Organizational Phase A gate:** `PHASE_A_BLOCKED`

## Outcome

The PostgreSQL runtime suite now contains explicit test coverage for migration 036 and claim-fencing scenarios A–F. Its existing HTTP runtime cases cover scenario G's duplicate delivery, changed-raw-body conflict, and canonical Orders idempotency. The tests compile, but the verified Prompt 080 database target is not available: Docker engine connectivity remains unavailable, and the local PostgreSQL service is not verified as disposable. PostgreSQL tests and migration assertions were not executed. No runtime acceptance is claimed.

## Environment and safety gate

- Inspected Git status before editing. Many unrelated application, infrastructure, and documentation files were already modified or untracked; those changes were preserved.
- Docker CLI and Compose remain installed, but `docker info --format '{{.ServerVersion}}'` still fails because the `desktop-linux` engine named pipe `//./pipe/dockerDesktopLinuxEngine` is unavailable.
- PostgreSQL 18.6 clients and a running Windows `postgresql-x64-18` service exist. Service/database ownership and isolation are unverified; no connection was attempted.
- Prompt 080's target `restaurant_prompt080_claim_fencing` on `127.0.0.1:55480` is **not provisioned**. No container, database, migration, event row, or cleanup action was performed.
- Runtime target guard verification was performed with `AGGREGATOR_RUNTIME=1`:
  - Missing target variables failed with the required explicit-target guard before connection.
  - The previous fallback database name `restaurant_prompt070_aggregator_runtime` failed the same guard before connection.
- The runtime suite also checks the connected database/user and the applied migration-036 ledger entry plus nullable UUID column before it creates application fixtures.

## Test coverage authored

Updated `server/tests/integration/aggregator.postgres.runtime.test.ts` to use the actual `SequelizeAggregatorRepository` against PostgreSQL:

| Coverage | Assertions in the runtime suite |
|---|---|
| A — Normal claim/completion | A received row starts without claim identity; claim stores a UUID, increments attempts, and writes the supplied timestamp; matching UUID completes and clears claim. |
| B — Concurrent claims | Two simultaneous repository claim calls for the same event produce exactly one winner; persisted identity, attempt count, and timestamp match that winner. |
| C — Stale reclaim/old success | Controlled stale timestamp permits a second claim with a new UUID; old success cannot alter status/order/claim/attempt/time; current claim completes. |
| D — Stale reclaim/old failure | Old claim cannot alter status, retry metadata, timestamps, or active UUID; current claim's failure is persisted. |
| E — Competing recovery | Two concurrent stale-recovery calls yield one owner, one attempt increment, and one persisted new generation. |
| F — Retry exhaustion | A stale claim at `max_attempts` is terminalized, its claim is cleared, and old success/failure cannot resurrect or alter the terminal row. |
| G — Event integrity/Orders | Existing PostgreSQL HTTP tests exercise exact duplicate delivery, changed raw bytes for the same event identity, real canonical Orders creation/idempotency, and recovery after Order commit. |

Concurrency tests use simultaneous PostgreSQL-backed repository calls (`Promise.all`) and controlled database timestamp updates; no arbitrary sleep is used as the race mechanism. Test events are synthetic and uniquely identified. Runtime remains explicit opt-in; the retry worker remains unconfigured by default. Existing synthetic HTTP setup directly enables only its synthetic database mapping for test requests; it does not call a live provider.

### Migration 036 test

Added a controlled migration test which:

1. Requires migration 036 in the ledger and a nullable `uuid` `claim_id` column before fixtures.
2. Captures the full event-table column list, the migration ledger, and event rows represented without the transient claim column.
3. Requires no active processing claim before down.
4. Invokes only the exported migration 036 `down` function directly, never `MigrationRunner.down()`.
5. Verifies the event table differs only by the `claim_id` column, and ledger/other event data remain unchanged.
6. Reapplies migration 036 in `finally` once down completed, then verifies the original schema, unchanged ledger/data, and that a pre-existing received row remains valid and claimable with a fresh claim UUID.

This is limited to the explicitly verified disposable database. Dropping `claim_id` necessarily discards values in that column, so the test requires no active claims and compares all other event data. The migration runner remains unchanged; its broad `down()` behavior is not used.

## Validation results

Commands run:

| Command/check | Actual result |
|---|---|
| `AGGREGATOR_RUNTIME=0 npm run server:test -- --runTestsByPath server\tests\unit\aggregator-webhooks.test.ts server\tests\unit\aggregator-repository.test.ts server\tests\unit\aggregator-retry-worker.test.ts server\tests\integration\aggregator.postgres.runtime.test.ts` | Exit 0; **3 unit suites / 17 tests passed**; **1 PostgreSQL suite / 12 tests skipped**. This compiled the new runtime test file, but is not PostgreSQL evidence. |
| Runtime opt-in test invocation with missing database variables | Expected nonzero result; explicit-target guard verified before connection. |
| Runtime opt-in test invocation using fallback name `restaurant_prompt070_aggregator_runtime` | Expected nonzero result; unexpected-target guard verified before connection. |
| `npm run server:build` | Exit 0; passed. |
| Docker engine query | Unavailable; runtime execution blocked. |
| PostgreSQL runtime suite and migration-036 test | Not run. |
| `git diff --check` | Passed; unrelated pre-existing client LF/CRLF notices only. |

No Prompt 078–080 results were reused as current PostgreSQL evidence. Historical results are identified as historical in those reports.

## Limits and remaining work

- Runtime scenarios A–G and migration down/up are authored but unexecuted; no database row state or server identity was observed in Prompt 081.
- Full backend suite was not rerun; the prompt requested focused unit tests and backend build.
- The migration procedure requires the runtime suite to start with all normal migrations applied. The test directly invokes migration 036's exported functions and preserves the runner's ledger, avoiding its broad rollback.
- Stable canonical Orders idempotency remains necessary because event claim completion and Order persistence are separate operations; exactly-once processing is not claimed.
- No adapter, provider contract behavior, webhook authentication/digest semantics, Orders lifecycle, mapping default, retry-worker default, production configuration, or Phase A gate was changed.

## Recommended next action

Restore Docker Desktop engine connectivity, provision and verify the documented Prompt 080 disposable container/database identity, then run the opt-in PostgreSQL suite and migration 036 test before treating claim fencing as runtime-accepted.
