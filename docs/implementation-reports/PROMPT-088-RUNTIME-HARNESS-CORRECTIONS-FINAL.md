# Prompt 088 - Aggregator Runtime Harness Corrections and Full Revalidation

## Decision

**Primary status: `RUNTIME_ACCEPTANCE_PASS`**

**Organizational Phase A: `PHASE_A_BLOCKED`**

All **12 real PostgreSQL runtime tests passed, 0 failed, 0 skipped**, including
scenarios A-G and migration 036 direct down/preservation/reapply. Focused unit
tests, the full database-free backend regression, server build, test TypeScript
type-check and whitespace checks also passed.

This is technical acceptance of the guarded disposable PostgreSQL test path.
It does not authorize live Zomato/Swiggy integration, provider capability changes,
or partner certification.

## Original failures and evidence-backed corrections

Read the complete [Prompt 087 report](PROMPT-087-ISOLATED-POSTGRESQL-RUNTIME-ACCEPTANCE-FINAL.md)
and verified its retained session log existed before reading the actual failure
stacks. No original database remained available for retrospective queries.

| Original failure | Evidence and correction | Revalidation |
| --- | --- | --- |
| C: old-worker success throws | Original call used `stale-worker-order`; migration 034 declares UUID `order_id`. Replaced only the synthetic order value with deterministic UUID `08800000-0000-4000-8000-000000000001`. | Real stale call returned without changing worker B's processing state, attempt count, claim UUID, order ID or attempt timestamp. Worker B then completed successfully. |
| F: old-worker success throws | Same invalid synthetic UUID input and repository stack as C. Applied the same valid input correction, without changing the terminal predicates. | Exhausted stale-claim recovery returned null and terminalized the event; after stale success and failure writes, every existing terminal-state assertion passed. |
| Migration snapshot `.replace` on undefined | Installed Linux Sequelize **6.37.8** recognizes the exact `SELECT table_name FROM information_schema.tables` prefix and returns arrays via `rows.map(row => Object.values(row))`, not `{ table_name }` objects. Added validated test-only normalization. | The actual special-case query ran successfully; full original schema/data/ledger assertions completed across down/reapply. |
| Retry worker returned 1 instead of 0 | Original failed migration snapshot left a `RECEIVED` fixture. The production due scan is global and includes such fixtures. Added exact per-test claim-fixture cleanup, real selection observation and a controlled recreation of this leftover state. | Recreated leftover was the sole selected event and processed count was 1; the clean global scan then returned no rows and count 0; exactly the intended retry subsequently processed with count 1. |

The original C/F logs did not expose a PostgreSQL SQLSTATE. No historical SQLSTATE
is inferred or reported. With valid order UUIDs, unchanged production SQL and all
subsequent fencing assertions passed. No reproducible production defect was found.

The exact event selected in the historical Prompt 087 run cannot be recovered
after its database was removed. The controlled current reproduction proves the
leftover-fixture mechanism and exact current selection, not a historical row ID.

## Files changed

- [Runtime suite](../../server/tests/integration/aggregator.postgres.runtime.test.ts):
  valid UUID input and identity-distinctness assertions; validated snapshot result
  handling; exact owned-fixture cleanup; row-level retry diagnostics and real
  processor observation; explicit retry clock and owned-row next-attempt setup.
- [Snapshot helper](../../server/tests/helpers/aggregator-runtime-snapshot.ts):
  normalize Sequelize single-column array rows or explicitly aliased object rows;
  validate identifier shape and quote embedded double quotes safely.
- [Snapshot helper tests](../../server/tests/unit/aggregator-runtime-snapshot.test.ts):
  **15** new cases covering actual normalized arrays, aliased rows, empty results,
  null/invalid/unexpected shapes, empty/NUL identifiers and safe quoting.
- [Setup guide](../integrations/zomato/POSTGRESQL-CLAIM-FENCING-RUNTIME-SETUP.md):
  current runtime evidence and resource/image lifecycle.
- This final report.

**No production file changed.** No dependency/manifest, migration, repository,
retry-worker, provider, Orders, orchestration, Compose, Dockerfile or identity-guard
behavior was changed. No assertion was removed or weakened, and no live test was
skipped. The original 12-test suite now completes all previously failing paths.

## Snapshot and fixture safety

The snapshot keeps the original catalog query and consumes its actual Sequelize
result shape. Invalid names/results throw rather than omitting tables or casting
away type errors. Empty catalogs remain empty. Table identifiers come only from
validated catalog results and are SQL-quoted; nullable data remains intact through
JSON snapshots. Invalid/missing aggregate results also throw.

Preservation coverage remains:

- Public columns, types, nullability and defaults except the intended `claim_id`.
- Public indexes and constraint definitions.
- Complete unrelated public base-table data.
- Aggregator event rows excluding only the intentionally removed claim column.
- All migration ledger names and applied timestamps.

Claim fixtures are registered after insertion and removed in `afterEach` by exact
event UUID **and** restaurant UUID. Cleanup runs after assertions, including when
a test fails. It does not globally delete events, filter the production due query,
terminalize unrelated work or change retry eligibility. The existing migration
test's conditional `finally` restoration is unchanged.

## Deterministic retry evidence

The production query selects globally eligible `RECEIVED` events, due
`RETRYABLE_FAILURE` events, and processing claims stale by five minutes. Ordering
is `COALESCE(next_attempt_at, last_attempt_at, received_at)`, then event UUID.
The worker returns the number whose real processor returned true, not the number
of rows scanned.

The test uses that unchanged query and processor. A recording wrapper delegates
every call to the real webhook service; it neither mocks results nor narrows the
selection scope. A single explicit `now` is supplied to the real worker, and only
the current retry fixture's next-attempt time is set relative to that clock.

Observed scope:

- Restaurant: `30dc4cb8-cd36-4210-a064-cdca6e7566c3`.
- Mapping: `d5fa15c4-4c61-4276-ba5e-a4fbaad9cb76`.
- Worker time: `2026-10-17T06:22:45.698Z`.

| Phase | Actual selection and result |
| --- | --- |
| Recreated failed-migration leftover | Event `00eb6025-3a34-469c-8193-516f181d1c05`; external ID `claim-migration-leftover-87a043ff-24f3-4385-b2cb-7bc5145dc4fb`; `RECEIVED`, attempts 0/5, null next/last attempt. Sole due row; owned claim fixture, not current retry fixture. Exact recorded processor call matched its event/restaurant. Worker returned 1; persisted `SUCCEEDED`, attempts 1, cleared claim, expected order ID. |
| Intended zero-due assertion | Global due result `[]`, diagnostic rows `[]`, no processor calls; worker returned 0. |
| One specific due retry | Event `3cb67250-9f39-42ce-b952-bba85f119867`, external ID `worker-due-event-071`; `RETRYABLE_FAILURE`, attempts 1/5, next attempt `2026-10-17T06:22:44.698Z`. Sole due row; current retry fixture. Recorded processor call matched exactly; worker returned 1; persisted `SUCCEEDED`, attempts 2, normalized order cleared. |

Safe diagnostics include IDs/scope, status, attempt counts, next/last/received
timestamps and fixture ownership. They contain no credentials, payloads, tokens
or connection strings. All later capability/restaurant authorization assertions
also completed.

## Preflight and fresh isolated execution

Git status and staging were inspected before edits; existing modified/untracked
work was preserved. The original runtime test was backed up in session files for
a complete diff review. Staging remained empty.

Before any live provisioning:

- Focused Jest tests: **36 passed / 5 suites, 0 failed, 0 skipped**.
- Server build and test type-check: exit 0.
- Tracked diff and changed-untracked-file whitespace checks: passed.
- IDE test discovery found no runnable tests; the repository's documented Jest
  command was used directly, without installing tools or dependencies.

Re-inspected the retained image immediately before removal. Its actual ID matched
`sha256:27a6561502dc4c5444751174d0fa81e0d5e20d4896a294cf7885698660f9eab1`
and purpose `prompt085-aggregator-runtime`. Removed only that authorized tag.
Task database resources were absent. Then executed the unchanged command:

```powershell
.\scripts\run-prompt085-runtime.ps1 -Execute
```

Fresh source image build succeeded:
`sha256:71eebbf3eb59c4adac071f90727b274899ce4eecac8c3d643ee718b567fb4b6f`.
The corrected server sources were copied in a new layer; the reviewed Node 20
Alpine npm dependency layer was cached. No new clean-install claim is made.

| Identity / safety property | Verified result |
| --- | --- |
| Compose project / purpose | `restaurant-prompt085-aggregator` / `prompt085-aggregator-runtime` |
| PostgreSQL container | `5e91810de37b03efcf8e7058d2e8ef613c91d8b9f2dcf49c512cb6a6f5b64d37` |
| Runner container | `f7654513a25690ead38496ca876577a7d7f58096e66f07b8a1ebc78de510f57a` |
| Internal bridge | `restaurant_prompt085_internal` |
| Network ID | `c79b962ac5a8da7242a69807b399239324df881a3f6eaf4918ffef4c1f000be0` |
| Sole database volume | `restaurant_prompt085_claim_fencing_data`, mounted at `/var/lib/postgresql` |
| Database / user | `restaurant_prompt085_claim_fencing` / `prompt085_runtime` |
| Service DNS / observed server | `prompt085-postgres:5432` / `172.19.0.2:5432` |
| Server version | `180006` (PostgreSQL 18.6) |
| System identifier | `7697518041798332455` |
| Published ports | None |
| Network membership | Only the verified database and runner |
| Runner restrictions | Non-root `node`, read-only root, temporary `/tmp`, no host-source/socket mounts, dropped capabilities and no-new-privileges configuration |
| Runtime opt-ins | Both required and enforced; no manual bypass |
| Initial public tables | `[]` |
| Before / after supported migration workflow | All 36 unapplied / all 36 applied, with 035 followed by 036 |

The orchestrator checked exact ownership/service labels, mounts, image and network
configuration, then independently obtained the server identifier in the verified
container. SQL identity validation matched database, user, server address/port,
system identifier and PostgreSQL 18 before migrations. The suite repeated identity
and nullable-UUID preflight before fixture writes. Missing/mismatched evidence
remains fail-closed, covered by the focused guard tests.

No Windows PostgreSQL, fallback, shared, development or production database was
used. Isolation was not weakened and PostgreSQL was not published to the host.

## Live acceptance results

| Scenario | Result |
| --- | --- |
| A - Normal persisted claim and completion | PASS |
| B - Concurrent eligible claims, exactly one owner | PASS |
| C - Stale reclaim rejects old-worker success; newer worker completes | PASS |
| D - Stale reclaim rejects old-worker failure | PASS |
| E - Competing stale recovery, exactly one winner | PASS |
| F - Retry exhaustion, stale-success/failure immutability and no resurrection | PASS |
| G - Duplicate delivery, changed raw-body conflict, real canonical Orders lookup/idempotency, concurrent delivery and post-commit recovery | PASS |

All other runtime cases passed: mapping/credential/outlet validation, no-adapter
fail-closed behavior, verified/unverified callback handling, controlled migration
preservation, and complete retry/restart/capability/restaurant checks.

### Migration 036: individual live assertions

| Assertion | Result |
| --- | --- |
| Ledger shows 036 applied after supported migration up; nullable UUID exists | PASS |
| Baseline event schema, ledger, event rows, unrelated columns/indexes/constraints/data captured | PASS |
| No active processing claim with a claim UUID before rollback | PASS (count 0) |
| Only exported migration 036 direct down invoked | PASS |
| Event schema equals baseline excluding only `claim_id` | PASS |
| Event data excluding claim identity unchanged after down | PASS |
| Migration ledger entries/timestamps unchanged after down | PASS |
| Unrelated public schema, indexes, constraints and data unchanged after down | PASS |
| Conditional finally reapplication restores column | PASS |
| Restored event schema equals original, including nullable UUID | PASS |
| Ledger, event rows and unrelated schema/data equal baseline after reapply | PASS |
| Existing received event remains valid and can acquire a fresh claim UUID | PASS |
| Existing event can complete through real fenced repository path | PASS |

No broad `MigrationRunner.down()` was invoked. The normal direct-down path exercised
the existing `finally` reapply. No artificial mid-test failure was injected; the
conditional recovery logic remains present and unchanged.

## Validation counts and environments

| Check | Passed | Failed | Skipped | Result |
| --- | ---: | ---: | ---: | --- |
| Focused aggregator units, including snapshot and guard tests | 36 tests / 5 suites | 0 | 0 | Exit 0 |
| Full backend, runtime explicitly disabled | 281 tests / 83 suites | 0 | 192 tests / 25 suites | Exit 0; 473 tests / 108 suites discovered |
| Live Linux PostgreSQL suite | 12 tests / 1 suite | 0 | 0 | Exit 0 |
| Migration 036 live preservation (included in preceding row) | 1 test | 0 | 0 | Passed; not an additional runtime test |
| Server build | 1 invocation | 0 | 0 | Exit 0 |
| Test TypeScript type-check | 2 invocations | 0 | 0 | Exit 0; repeated after final harness edit |
| Tracked diff and changed untracked whitespace checks | Passed before live and at final verification | 0 | 0 | Passed |

Database-free regression/build/type checks ran on the existing Windows dependency
installation, Node **24.20.0**, npm **11.5.2**; no packages were installed. The real
runtime suite ran inside the repository's established Node 20 Alpine runner, not
against Windows node_modules. The backend regression explicitly set
`AGGREGATOR_RUNTIME=0`; its 192 skipped tests include the 12 opt-in runtime tests and
are not counted as passes. The 15 new database-free tests explain the increase from
266 to 281 backend passes.

Existing PowerShell native-stderr wrappers and Git LF-to-CRLF advisory warnings did
not change the actual successful process exit codes.

## Cleanup, preservation and remaining blockers

The unchanged orchestrator completed successfully and its ownership-checked
`finally` removed the exact runner/database containers, network, dedicated volume
and execution image. Final independent listings confirmed all absent, with no
task-purpose containers remaining.

**No task-specific image is retained:** the existing workflow removes its verified
image and does not offer an image-retention option. Shared BuildKit/cache and
unrelated Docker resources were preserved. No broad prune, service, firewall or
global Docker change occurred.

No files were staged, committed, reverted or deleted. Unrelated modified and
untracked work was preserved. Manifest SHA256 values remained:

- `package.json`: `8198CB9C6CD38058A9A256A9766DF89F8AB3C733CADC79D352EA39CA31A1785D`
- `package-lock.json`: `F7E6F481D0AE54DE27D8E8828E9B18E24D44B14E075F62F5B5385797D9001CCA`

Actual logs are retained in this session's `files/prompt088-runtime.log`,
`files/prompt088-focused-preflight.log`, and `files/prompt088-full.log`. The original
Prompt 087 log remains preserved separately. No secrets or generated archives were
added to the repository.

There is no remaining blocker for this technical runtime acceptance scope.
Next: use this verified evidence in a separately authorized Phase A review; do not
advance the organizational gate or enable live provider capabilities automatically.
