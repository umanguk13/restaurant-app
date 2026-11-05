# Prompt 092 — Event-Ledger Observability Final Report

**Assessment date:** 2026-10-19
**Final status:** `OBSERVABILITY_MATRIX_READY_PHASE_A_STILL_BLOCKED`
**Organizational gate:** `PHASE_A_BLOCKED`

## Evidence inspected

Required governance/readiness documents:

- [Prompt 091 final report](./PROMPT-091-INTERNAL-AGGREGATOR-BACKLOG-FINAL.md)
- [Internal aggregator engineering backlog](../integrations/zomato/INTERNAL-AGGREGATOR-ENGINEERING-BACKLOG.md)
- [Repository capability evidence](../integrations/zomato/REPOSITORY-CAPABILITY-EVIDENCE.md)
- [Phase A technical readiness audit](../integrations/zomato/PHASE-A-TECHNICAL-READINESS-AUDIT.md)
- [Technical acceptance test plan](../integrations/zomato/TECHNICAL-ACCEPTANCE-TEST-PLAN.md)

Source files inspected directly:

- [aggregators.ts](../../server/src/modules/integration/domain/aggregators.ts)
- [aggregator-webhooks.ts](../../server/src/modules/integration/application/aggregator-webhooks.ts)
- [aggregator-retry-worker.ts](../../server/src/modules/integration/application/aggregator-retry-worker.ts)
- [aggregator-repository.ts](../../server/src/modules/integration/infrastructure/aggregator-repository.ts)
- [migration 034](../../server/src/modules/integration/infrastructure/migrations/034-create-aggregator-foundation.ts) and [migration 036](../../server/src/modules/integration/infrastructure/migrations/036-fence-aggregator-event-claims.ts)
- [integration routes.ts](../../server/src/modules/integration/presentation/routes.ts)
- [metrics.ts](../../server/src/infrastructure/observability/metrics.ts)
- [request-logging.middleware.ts](../../server/src/middleware/request-logging.middleware.ts) and [error.middleware.ts](../../server/src/middleware/error.middleware.ts)
- [app.ts](../../server/src/app.ts) and [server.ts](../../server/src/server.ts)
- [aggregator-operations.component.ts](../../client/src/app/features/integrations/aggregator-operations.component.ts)
- [Orders controllers.ts](../../server/src/modules/orders/presentation/controllers.ts) and [Orders use-cases.ts](../../server/src/modules/orders/application/use-cases.ts)

Tests inspected directly:

- [aggregator-webhooks.test.ts](../../server/tests/unit/aggregator-webhooks.test.ts)
- [aggregator-repository.test.ts](../../server/tests/unit/aggregator-repository.test.ts)
- [aggregator-retry-worker.test.ts](../../server/tests/unit/aggregator-retry-worker.test.ts)
- [aggregator.postgres.runtime.test.ts](../../server/tests/integration/aggregator.postgres.runtime.test.ts)

The repository `HEAD` at inspection was `c71413f`. The worktree contains extensive pre-existing modified and untracked files, including the inspected aggregator sources/tests. Those files were preserved; none were staged, reset, cleaned, stashed, or committed. No database tests, migrations, fixtures, partner tests, or external requests were run for this task.

## Matrix entry counts

The requirements matrix contains **28 diagnostic entries**:

| Status | Count |
|---|---:|
| `EXISTS_VERIFIED` | 5 |
| `PARTIALLY_AVAILABLE` | 18 |
| `PROPOSED_NOT_IMPLEMENTED` | 2 |
| `BLOCKED_ON_OPERATIONAL_DECISION` | 1 |
| `BLOCKED_ON_PARTNER_CONTRACT` | 1 |
| `INSUFFICIENT_EVIDENCE` | 1 |
| **Total** | **28** |

The matrix statuses describe present source evidence or an explicit blocker for a proposed signal. The metric-definition table separately lists future measurements that are not implemented.

## Existing observability versus proposed signals

Verified current capabilities include persisted event status/attempt/error/timestamp fields; a protected, restaurant-scoped event list and operator UI; generic HTTP request/error counts and total duration by method/route template/status class; generic request and error logs; fixed-code retry worker error logs; and general dispatcher/realtime/Redis/database diagnostics. The worker is opt-in and disabled by default in tested configuration.

Not verified as current aggregator telemetry: event-specific acceptance/duplicate/conflict counters, event-processing latency histograms, backlog or oldest-age gauges, retry/terminal outcome counters, claim-contention/fencing counters, continuous database-dependency telemetry, or worker heartbeat/availability. Proposed metric definitions are documented but not implemented.

## Highest-priority gaps and dependencies

1. **Worker and database health visibility:** no aggregator worker heartbeat or continuing dependency status is exposed. Requires Engineering/Operations ownership, D-21 review, D-24 and later release approval.
2. **Attempt and terminal-outcome measurement:** current event row retains latest state and `attempt_count`; standard terminal processing failures do not reliably populate `completed_at`. A reliable terminal transition timestamp and attempt-level counts are prerequisites for accurate rates/latency. Changes require Engineering/Operations review and authorization.
3. **Claim contention/fencing distinctions:** current outcome writes are fenced, but zero-row results are not observed and no reason is persisted. Instrumentation must not misclassify all failed claim attempts as contention. Requires Engineering/SRE review and D-24.
4. **Post-commit Order recovery diagnostics:** a canonical Order can commit before event completion; the event may show retryable failure with `order_id` null until recovery. Stable idempotency supports recovery, but current diagnostics do not identify this phase. Proposed correlation/outcome signal requires Engineering and access/privacy review.
5. **Retention and diagnostic access policy:** log entries include tenant/user identifiers; access and retention policy was not established in inspected source. Security/Legal/Privacy/business decisions are required; no retention period is assumed.

Provider-specific callback verification, acknowledgement/rejection, redelivery interpretation, and partner outcome reporting remain dependent on authorized partner contracts and relevant governance approvals.

## Security and privacy observations

- Aggregator business code does not log raw webhook payloads, signatures, authorization headers, or credential references in the inspected paths.
- The retry worker logs an internal event UUID and fixed error code, not the caught exception string; the unit test checks that a sample sensitive message is absent.
- Generic request logs include organization/workspace/restaurant/outlet/user identifiers. Treat these as restricted operational data; least-privilege access and retention were not established by this source review.
- Production/staging error middleware omits raw error objects; development/test logs include them. Broader adapter-error redaction was not proven.
- Existing metrics use method, route template, and status class, not arbitrary event IDs; no aggregator metric labels currently exist.
- Event-list responses omit normalized payload and digest and are restaurant-scoped; the response includes external account/event references, requiring continued access control.

These are documented boundaries and review items only; no logging or runtime behavior was changed.

## Files created or modified

Created:

- [docs/integrations/zomato/EVENT-LEDGER-OBSERVABILITY-REQUIREMENTS.md](../integrations/zomato/EVENT-LEDGER-OBSERVABILITY-REQUIREMENTS.md)
- [docs/implementation-reports/PROMPT-092-EVENT-LEDGER-OBSERVABILITY-FINAL.md](PROMPT-092-EVENT-LEDGER-OBSERVABILITY-FINAL.md)

No existing files were modified. No application source, tests, migrations, fixtures, provider flags, credentials, metrics exporters, dashboards, alerts, or runtime settings changed.

## Validation results

- `git diff --check`: passed.
- Repository-relative links introduced by the new documents: checked and resolve.
- `EXISTS_VERIFIED` claims: reviewed against source/API/test evidence; scope limits are stated in the matrix.
- Security/privacy and metric-cardinality guidance: explicitly reviewed; no unbounded labels, secrets, raw payloads, or unsupported retention duration are proposed.
- Worktree scope review: the two Prompt 092 documents are the only files created for this task; pre-existing modifications/untracked files were preserved.
- No database tests or migrations were run.
- `PHASE_A_BLOCKED` remains in force; no production behavior changed.

## Final status

`OBSERVABILITY_MATRIX_READY_PHASE_A_STILL_BLOCKED`
