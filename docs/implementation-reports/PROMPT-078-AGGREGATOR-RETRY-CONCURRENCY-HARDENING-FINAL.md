# Prompt 078 — Aggregator Retry Concurrency Hardening

**Final status:** `HARDENING_PARTIAL_RUNTIME_EVIDENCE_MISSING`
**Phase A gate:** `PHASE_A_BLOCKED`

## Summary

Current source confirmed the stale-worker race identified in Prompt 077. Stale recovery could reclaim an event row, but completion and failure updates only checked event ID and `PROCESSING` status. If Worker A resumed after Worker B reclaimed the row, A could overwrite B's newer state.

Added database-backed claim fencing. Each atomic claim/reclaim assigns a new UUID, and success/failure writes require the active UUID plus event and restaurant scope. Focused and full backend unit suites and the backend build passed. The PostgreSQL concurrency/runtime test was not run because no explicitly provisioned disposable database was available for this task; therefore PostgreSQL interleaving is not claimed as runtime-proven.

## Files changed

- `server/src/modules/integration/domain/aggregators.ts` — expose claim identity internally and require it, along with restaurant scope, for outcome updates.
- `server/src/modules/integration/infrastructure/aggregator-repository.ts` — generate a new UUID in the atomic claim update; fence success/failure/attempt-exhaustion writes and clear the active identity when the claim ends.
- `server/src/modules/integration/infrastructure/migrations/036-fence-aggregator-event-claims.ts` — add nullable `claim_id` to existing event rows. Legacy rows remain valid; a new UUID is assigned on their next successful claim. Rollback removes only the added column.
- `server/src/infrastructure/database/migration-runner.ts` — register migration 036 after migration 035.
- `server/tests/unit/aggregator-webhooks.test.ts` — test stale Worker A success/failure after Worker B recovery, competing recovery attempts, maximum retry count, terminal handling, duplicate delivery, and changed-payload conflicts.
- `server/tests/unit/aggregator-repository.test.ts` — assert atomic claim UUID generation and scoped claim-ID predicates on outcome writes.
- `server/tests/unit/aggregator-retry-worker.test.ts` — verify the worker remains disabled by default and is wired only when explicitly enabled with a runtime.
- `docs/integrations/zomato/PHASE-A-TECHNICAL-READINESS-AUDIT.md` — replace the unfenced-claim finding with the verified implementation and remaining test limits.
- `docs/integrations/zomato/TECHNICAL-ACCEPTANCE-TEST-PLAN.md` — update claim/recovery cases and current test evidence.
- This report.

No Order lifecycle, webhook authentication/raw-body handling, event digest, changed-payload conflict behavior, mapping activation safeguard, provider adapter, production configuration, or worker default was changed. No partner access or production readiness is claimed.

## Concurrency behavior

1. Worker A's successful claim stores UUID A.
2. If A's PROCESSING claim becomes stale under the existing five-minute policy, Worker B's conditional update atomically assigns UUID B and returns the claimed row.
3. A's later success or failure update includes UUID A and matches no row while B owns the event. B's outcome remains authoritative.
4. Concurrent recovery attempts cannot both update the same still-stale row: the successful conditional update advances `last_attempt_at` and claim UUID; other attempts no longer satisfy the stale predicate.
5. Attempt limits remain bounded by existing `max_attempts` (at most five). A stale event already at its limit is terminalized and its claim identity cleared.

The five-minute stale threshold is unchanged and is not represented as a partner requirement.

Claim fencing does not make the external Orders side effect and event-row completion atomic. A reclaimed worker may call Orders after an earlier worker has already committed an Order. The existing stable mapping/event-derived Orders idempotency key is still required to converge on the canonical Order; the system does not claim exactly-once processing.

## Payload integrity

Raw-body SHA-256 and the conflict response when the same event identity has different bytes are unchanged. Before any payload-equivalence change, obtain authorized partner answers on exact-byte stability across retries, event/order identity uniqueness scope and replay lifetime, and whether signature verification covers exact bytes or a canonical representation. JSON normalization or ignoring byte differences remains out of scope.

## Validation evidence

| Validation | Result |
|---|---|
| Focused aggregator webhook/repository/retry-worker tests | **3 suites passed; 17 tests passed; 0 failed** |
| Full backend regression suite (`AGGREGATOR_RUNTIME=0`) | **81 suites passed; 25 skipped; 262 tests passed; 185 skipped; 0 failed**. Runtime-gated database suites were not enabled. |
| Backend TypeScript build (`npm run server:build`) | **Passed** |
| PostgreSQL runtime/concurrent-claim test | **Not run**; no explicitly provisioned disposable database/connection was available. No fallback/shared database was used, and migration 036 was not applied. |
| `git diff --check` | **Passed**; pre-existing LF/CRLF notices were limited to unrelated client files. |
| Scope and compatibility review | No partner contact, live API call, mapping activation, production adapter/configuration, credentials, shared DB write, or Orders/Kitchen behavior change. |

The memory-backed service tests exercise race ordering; repository tests assert SQL fencing predicates. Neither substitutes for an actual PostgreSQL lock/interleaving test. Historical PostgreSQL/browser evidence in earlier reports remains historical and was not reused as current validation.

## Remaining risks and next action

- Run a fenced-claim runtime test against an explicitly provisioned disposable PostgreSQL database: same-event concurrent claims, stale reclaim while the first worker is paused, old success/failure after reclaim, attempt exhaustion, and migration up/down. Verify the exact target connection before writes and clean up only that task-created database.
- Confirm that all deployed instances apply migration 036 before using the revised repository code.
- Continue to retain stable Orders idempotency because Order commit and event completion are separate operations.
- Keep the retry worker opt-in. Partner-specific retry/acknowledgement semantics, contract access, credentials, and Phase A approvals remain unavailable; the organizational gate remains `PHASE_A_BLOCKED`.

**Recommended next action:** Provision an isolated, explicitly named disposable PostgreSQL database and run the claim-fencing concurrency/migration acceptance before relying on this change beyond unit-tested behavior.
