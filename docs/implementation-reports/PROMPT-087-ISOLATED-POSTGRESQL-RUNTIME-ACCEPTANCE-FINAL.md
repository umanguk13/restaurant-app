# Prompt 087 - Isolated PostgreSQL Runtime Acceptance After Lockfile Repair

## Decision

**Primary status: `RUNTIME_ACCEPTANCE_FAIL`**

**Organizational Phase A: `PHASE_A_BLOCKED`**

The isolated runner successfully reached its verified disposable PostgreSQL target,
applied all 36 migrations, and executed all 12 existing runtime tests. Results:
**8 passed, 4 failed, 0 skipped**. This is an actual database-backed failure, not
a Docker availability or dependency-installation blocker. PostgreSQL runtime
acceptance and migration 036 preservation acceptance are not established.

No application, migration, guard, test assertion, dependency, or configuration was
changed to obtain these results. This prompt adds only this report.

## Preflight and image handling

- Inspected Git status and staging before execution; the worktree already contained
  extensive modified and untracked work. No files were staged.
- Reviewed the existing orchestrator, Compose topology, Dockerfile, runtime
  tests/helpers, migration 036, migration runner, setup guide, and Prompt 085/086
  reports.
- Confirmed the corrected lockfile and the established `node:20-alpine` baseline.
  The regression image reports Node.js **20.20.2**, npm **10.8.2**.
- Confirmed task database containers, network, and volume were initially absent.
- Before removal, inspected the retained image and verified both the exact ID
  `sha256:721df91b0749d11d05af605bbeabe0daa7065f911d449a8793d33de96f2e59c4`
  and purpose label `prompt085-aggregator-runtime`. Removed only its task-specific
  tag, as explicitly authorized for the orchestrator's preflight.
- Executed the existing, unmodified command:
  `.\scripts\run-prompt085-runtime.ps1 -Execute`.
- Runner rebuild succeeded:
  `sha256:a9f4e9f3d89b99250b80cf7f2bf876408cac499c5a14bb7fbda5e23b4affcfe6`.
  Its reviewed dependency-installation layer was cached. This run does not claim
  another clean, uncached npm installation; that evidence belongs to Prompt 086.

## Verified resource identity and isolation

| Property | Observed value |
| --- | --- |
| Compose project | `restaurant-prompt085-aggregator` |
| Resource purpose | `prompt085-aggregator-runtime` |
| PostgreSQL container | `750129451a0f11cc8d76e6b7a1d995ee735cea2f6d231ba4562104bc5d66918c` |
| Runtime runner container | `5b336b1d340dcb8d7c2f52cc04fa48baff3b167972c520ab069a53bd65ebeb35` |
| Network | `restaurant_prompt085_internal` |
| Network ID | `0aca7456c4f6b8d96f873b3fe14c9c39f024cbb034de1df9380f46ae8cab7c05` |
| Dedicated named volume | `restaurant_prompt085_claim_fencing_data` |
| Database | `restaurant_prompt085_claim_fencing` |
| Database user | `prompt085_runtime` |
| Service DNS / port | `prompt085-postgres:5432` |
| Observed server address / port | `172.19.0.2:5432` |
| PostgreSQL version number | `180006` (18.6) |
| PostgreSQL system identifier | `7697513695273439271` |
| Initial public tables | `[]` |

The orchestrator verified ownership/project/purpose/service labels, the database
volume mount, an internal-only network, no published PostgreSQL ports, and exactly
the expected database and runner network attachments. It verified the runner image,
read-only filesystem, and absence of host-source, host-data, or Docker-socket mounts.
The reviewed runner configuration uses non-root `node`, temporary filesystem space,
dropped capabilities, and no-new-privileges.

Both explicit runtime opt-ins remained required. Target guards and independent
container-side/SQL identity checks were not bypassed. The runner compared the actual
database name, user, server IP/port, PostgreSQL major version and administrative
system identifier with the verified disposable target before migrations. The runtime
suite repeated identity and migration/nullable-UUID preflight before fixtures.
Focused target-guard unit tests passed, including invalid/missing evidence rejection.

No Windows PostgreSQL, fallback, development, shared, or production database was
used. No host PostgreSQL port was published. Ephemeral database credentials were
not printed or persisted in source or this report.

## Migration application and controlled preservation

The supported `MigrationRunner.status()` initially reported all **36 unapplied**.
`MigrationRunner.up()` completed, and subsequent status reported all **36 applied**,
with `035-enforce-null-outlet-order-idempotency` followed by
`036-fence-aggregator-event-claims`. The runtime preflight verified the migration
036 ledger entry and `claim_id` as nullable PostgreSQL `uuid`.

The controlled migration test failed while collecting its unrelated-table data
snapshot, before checking its active-claim rollback precondition and before entering
the direct-down/recovery block:

```text
TypeError: Cannot read properties of undefined (reading 'replace')
at unrelatedData (...aggregator.postgres.runtime.test.ts:165:36)
at ...aggregator.postgres.runtime.test.ts:304:33
```

| Verification | Result |
| --- | --- |
| Initial empty database and migration status | Passed |
| Supported application of migrations 001-036 | Passed |
| Applied ledger and nullable UUID preflight | Passed |
| Complete baseline schema/ledger/data snapshot | Failed during unrelated-table data collection |
| Controlled rollback precondition assertion | Not reached |
| Direct migration 036 `down` | Not run |
| Only-column removal / unrelated schema, ledger and data preservation | Not verified |
| Direct reapply and post-reapply preservation | Not run / not verified |
| Recovery after partial column removal | Not necessary: no direct down occurred |

No broad migration rollback was invoked. Because failure preceded any direct
schema removal, no restoration was necessary before the existing cleanup. Later
claim tests executed against the still-applied schema; they do not establish
down/reapply preservation.

## Actual PostgreSQL runtime results

One suite executed: **1 failed suite; 8 passed tests, 4 failed tests, 0 skipped**.
Jest and the orchestrator returned failure (exit 1).

| Scenario | Result | Executed evidence / limitation |
| --- | --- | --- |
| A - Normal claim and completion | PASS | Persisted claim UUID and fenced completion assertions passed. |
| B - Concurrent claims | PASS | Competing claims produced only one owner. |
| C - Stale reclaim / old-worker success | FAIL | Reclaim ran, but old-worker `markSucceeded` threw at repository line 186, called from runtime test line 398. Subsequent stale-result and new-worker completion assertions were not reached. |
| D - Stale reclaim / old-worker failure | PASS | Old claim could not overwrite the newer claim's failure result. |
| E - Competing stale recovery | PASS | Concurrent stale recovery produced only one winner. |
| F - Retry exhaustion and terminal protection | FAIL | Exhaustion terminalization assertions passed, then old-worker success write threw at repository line 186, called from test line 516. Remaining terminal-state immutability assertions were not reached. |
| G - Delivery and canonical Orders idempotency | PASS | Real Orders creation/lookup, duplicate delivery, changed raw-body conflict, concurrent delivery and post-Order-commit recovery assertions passed. |

The other five tests account for three passes and two failures:

- PASS: disabled mappings, credential-input rejection, and outlet ownership.
- PASS: fail-closed behavior without a verified provider runtime.
- PASS: rejection of unverified callbacks and single persistence across duplicate
  verified delivery.
- FAIL: controlled migration 036 preservation snapshot described above.
- FAIL: bounded retry/restart and capability/restaurant visibility test. At line
  910, `retryWorker.runOnce()` returned **1**, expected **0**. Earlier assertions
  executed, but the subsequent explicit due retry and permission/visibility
  assertions were not reached. This entire test is failed, not partially counted
  as a pass.

## Diagnosis: confirmed findings versus hypotheses

### Confirmed snapshot result-shape defect

The snapshot SQL starts with
`SELECT table_name FROM information_schema.tables`. Inspection of the installed
Sequelize PostgreSQL query handler inside the same Linux image confirmed a special
case for precisely that prefix: it returns `rows.map((row) => Object.values(row))`.
The helper instead destructures each result as `{ table_name }`, so its value is
undefined and `.replace` throws. The TypeScript generic does not change that runtime
result shape. This explains the observed snapshot exception without implicating
migration 036's down/up implementation.

### C/F: invalid synthetic order UUID is a source-supported hypothesis

Both failing stale-success calls pass the literal `stale-worker-order`.
Migration 034 defines `order_id` as UUID, and `markSucceeded` assigns that argument
to `order_id` even when its stale claim predicate should match no row. PostgreSQL
input conversion can reject a non-UUID value before a zero-row update completes.
This is a strong explanation for these test-input failures, but the captured Jest
output contains only the Sequelize stack, not the underlying database error message
or SQLSTATE. No specific SQLSTATE or proven database cause is claimed here, nor is
successful old-worker fencing inferred from these exceptions.

### Retry test: cross-test due work is a hypothesis

The migration test creates a received event before its snapshot fails, leaving that
event unclaimed. Other scenarios also leave claim/retry state. The real repository's
due scan considers eligible events globally, rather than only the event currently
under test. Such earlier work is consistent with `runOnce()` returning one instead
of zero. The exact selected event was not logged; it cannot be identified
conclusively after disposable database cleanup. A production retry-policy defect
has not been established.

No assertions were weakened, cases skipped, or production behavior changed to mask
these failures.

## Database-free regressions

These checks used the rebuilt Linux runner with `--network none`, a read-only root
filesystem and temporary writable locations. Full backend tests explicitly used
`AGGREGATOR_RUNTIME=0`. They are separate evidence from the live results above.

| Check | Passed | Failed | Skipped | Result |
| --- | ---: | ---: | ---: | --- |
| Focused aggregator unit tests | 21 tests / 4 suites | 0 | 0 | Exit 0 |
| Full backend tests | 266 tests / 82 suites | 0 | 192 tests / 25 suites | Exit 0; 458 tests / 107 suites discovered |
| Live PostgreSQL runtime tests | 8 tests | 4 tests / 1 suite | 0 | Exit 1 |
| Migration 036 controlled live preservation test (included above) | 0 tests | 1 test | 0 | Failed before direct down |
| `npm run server:build` | 1 invocation | 0 | 0 | Exit 0 |
| `tsc -p server/tsconfig.spec.json --noEmit` | 1 invocation | 0 | 0 | Exit 0 |
| `git diff --check` | 1 check | 0 | 0 | Exit 0 |

The full backend suite's 192 skipped tests include the 12 opt-in PostgreSQL tests;
those skips are not passes. Migration preservation is one of the four live failures,
not an additional fifth failure. Git emitted existing LF-to-CRLF advisory warnings
for three client files, not whitespace-check failures. The new untracked report was
also checked separately for trailing whitespace.

Commands used for regressions inside the Linux image:

```text
npm run server:test -- --runTestsByPath server/tests/unit/aggregator-runtime-target.test.ts server/tests/unit/aggregator-webhooks.test.ts server/tests/unit/aggregator-repository.test.ts server/tests/unit/aggregator-retry-worker.test.ts
npm run server:test -- --runInBand
npm run server:build
node node_modules/typescript/bin/tsc -p server/tsconfig.spec.json --noEmit
```

## Cleanup, retained image and worktree preservation

- The existing orchestrator's ownership-checked `finally` cleanup removed the exact
  runner and PostgreSQL containers, network and dedicated volume identified above.
  Its output confirmed their absence.
- The unchanged orchestrator also removes its own verified execution image during
  cleanup. This is its existing task-specific behavior, not a broad image cleanup.
  A subsequent database-free image rebuild completed successfully for regressions
  and to retain a corrected runner for future reviewed execution.
- Retained tag: `restaurant-prompt085-runtime:local`.
- Retained image ID:
  `sha256:27a6561502dc4c5444751174d0fa81e0d5e20d4896a294cf7885698660f9eab1`.
  Independently inspected its purpose label `prompt085-aggregator-runtime` and
  non-root user `node`.
- Final independent Docker listings confirmed both named task containers, the
  network and volume absent, and no purpose-labeled runtime/regression containers
  remaining. The image is the intentionally retained task-specific resource.
- No broad prune, global configuration, firewall, Windows service, shared BuildKit,
  unrelated container, volume, network, or image modification was performed.
- Preserved all pre-existing modified/untracked files; staging remains empty.
  No commits, reverts, source deletion, or user-data cleanup occurred.
- Manifest SHA256 values remained unchanged from Prompt 086:
  - `package.json`: `8198CB9C6CD38058A9A256A9766DF89F8AB3C733CADC79D352EA39CA31A1785D`
  - `package-lock.json`: `F7E6F481D0AE54DE27D8E8828E9B18E24D44B14E075F62F5B5385797D9001CCA`
- Actual runtime output, failure stacks, migration status and cleanup output were
  preserved in the session's `files/prompt087-runtime.log`. Build, focused, backend
  and type-check logs are also retained there; no diagnostic archive or environment
  file was added to the repository.

## Exact next recommended action

Perform a narrowly reviewed **test-harness maintenance** task: correct the catalog
snapshot result shape without reducing preservation coverage; use valid synthetic
UUID inputs for stale-success tests; make due-work fixtures deterministic and
isolated without altering production retry semantics; and surface underlying SQL
errors safely if needed. Confirm the retry-count diagnosis with row-level evidence
on a fresh disposable target rather than assuming which event was processed.

Then rerun the complete guarded isolated workflow, including migration 036
down/preservation/reapply and every A-G assertion. Before using the current
orchestrator, explicitly review/remove only the retained image with its **current**
verified ID/purpose, because preflight rejects an existing image tag; the historical
Prompt 086 image ID no longer applies.

Do not treat the current run as runtime acceptance. Phase A stays blocked; no live
Zomato/Swiggy integration, provider capability enablement, or partner certification
is authorized or established.
