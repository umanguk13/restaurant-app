# Zomato Phase A Technical Readiness Audit

**Audit disposition:** `TECHNICAL_AUDIT_COMPLETE_BLOCKED_ON_PARTNER_AND_APPROVALS`
**Organizational Phase A gate:** `PHASE_A_BLOCKED`
**Scope:** Read-only source/test audit. No implementation, configuration, migration, mapping activation, partner contact, or live endpoint call was performed.

## Executive conclusion

The repository has a reusable, fail-closed aggregator foundation, but it does not have a Zomato adapter, Zomato authentication/signature implementation, approved credential resolver, partner contract, external catalog identity crosswalk, or Zomato order/menu/outlet/financial workflows. Provider capability flags remain false and `CONTRACT_PENDING`. The standard server startup does not inject an aggregator runtime; mapping creation is disabled and the API rejects enabling a mapping.

Internal Orders/Kitchen safeguards are source-verifiable: aggregator ingress derives scope from a saved mapping and creates an imported canonical Order; internal status transitions are constrained; Kitchen KOT creation is separate and rejects DRAFT Orders. These behaviors do not establish Zomato contract compatibility, partner acceptance, or end-to-end provider operation.

The present audit does not change the organizational gate. Sponsor authorization, business-owner/reviewer assignments, approved document exchange, partner eligibility/access, contract and sandbox evidence remain outstanding in the [Readiness Status](./READINESS-STATUS.md) and [Decision Register](./DECISION-AND-DEPENDENCY-REGISTER.md). No implementation is authorized.

## Evidence basis and limits

Evidence labels distinguish source inspection from tests and partner proof:

- `SOURCE_VERIFIED`: behavior is visible in current source.
- `CURRENT_UNIT_TEST`: an isolated unit test was actually run for this audit.
- `HISTORICAL_REPORT_ONLY`: recorded by an earlier report; not rerun here.
- `PARTNER_EVIDENCE_MISSING`: requires authorized partner documentation/access.
- `NOT_RUN`: no test or runtime evidence was collected for this audit.

Source reviewed included the aggregator provider contract, API routes, raw-body capture, webhook service, PostgreSQL repository/migration, retry worker/startup/shutdown, Orders ingress/lifecycle, and Kitchen KOT creation. This verifies code paths, not deployed configuration or production behavior.

The current focused unit run passed **27 tests in 4 suites**: aggregator webhook service, retry worker, Orders use cases, and Kitchen use cases. The tests use in-memory/mocked repositories and dependencies; they do not validate PostgreSQL transaction/constraint behavior, actual application HTTP middleware, deployment configuration, or Zomato compatibility. The `AGGREGATOR_RUNTIME=1` PostgreSQL suite was not run because it requires an explicit database/runtime setup; no database was created, seeded, migrated, or modified for this audit.

Earlier Prompt 071-R reports 5/5 synthetic PostgreSQL lifecycle tests and browser acceptance. Those results remain `HISTORICAL_REPORT_ONLY`, not current test evidence or Zomato certification. The historical browser report also records an unresolved console 504; it did not establish a Zomato defect or successful provider connection.

The prior contract inventory records that public Zomato material names operation families, while the detailed API reference required organization login and returned HTTP 401. No authorized contract, partner contact, eligibility decision, POS ID, sandbox/test-store, credentials, allowlist, or partner approval has since been evidenced in the reviewed repository material.

## Source-backed technical findings

| Area | Status | Current evidence and implication |
|---|---|---|
| Provider adapter and capability | `NOT_IMPLEMENTED` | [aggregators.ts](../../../server/src/modules/integration/domain/aggregators.ts) lists Zomato as `CONTRACT_PENDING`; inbound orders, status updates, menu sync, and availability sync are all false. No Zomato-specific adapter or production registration was verified. |
| Credential storage and activation | `FAIL_CLOSED_SOURCE_VERIFIED` | Mapping creation stores `credentialReference: null`; request validation does not accept a credential reference; safe responses expose only a configured boolean. The PATCH API rejects `enabled=true` with 409. No credential resolver is present. |
| Runtime registration | `NOT_CONFIGURED_IN_STANDARD_STARTUP` | [app.ts](../../../server/src/app.ts) only wires a webhook runtime when one is explicitly injected. Standard [server startup](../../../server/src/server.ts) calls `createApp` without one. A custom caller can inject a runtime, so this is not a claim that arbitrary deployments cannot supply one. |
| Webhook body/authentication boundary | `BOUNDARY_VERIFIED; PROVIDER_AUTH_UNKNOWN` | [app.ts](../../../server/src/app.ts) captures raw JSON bytes for aggregator webhook URLs; [integration routes](../../../server/src/modules/integration/presentation/routes.ts) require those bytes and cap the body at 256 KiB. The webhook service checks mapping/enabled state, calls the adapter verifier before normalization, and fails closed when no adapter exists. No Zomato verification algorithm, key lifecycle, replay window, or signature fixture exists. |
| Webhook rate limiting | `CONDITIONAL` | [routes/index.ts](../../../server/src/routes/index.ts) applies a 60/minute IP-keyed distributed limit when `rateLimits.enabled` is true. The effective deployment setting was not verified; it must not be assumed active. |
| Tenant/outlet scope | `SOURCE_VERIFIED; DB_RUNTIME_NOT_RUN` | The webhook resolves the mapping by provider/account reference. The [Orders ingress](../../../server/src/modules/orders/presentation/controllers.ts) checks mapping consistency and passes organization/workspace/restaurant/outlet from that mapping, not from callback body fields. Mapping creation validates the selected restaurant/workspace/organization and outlet ownership. This audit did not independently validate live database constraints or deployment data. |
| Event persistence and duplicate handling | `SOURCE_VERIFIED; DB_RUNTIME_NOT_RUN` | [Migration 034](../../../server/src/modules/integration/infrastructure/migrations/034-create-aggregator-foundation.ts) defines unique `(integration_id, external_event_id)` and bounded attempts. [Repository insertion](../../../server/src/modules/integration/infrastructure/aggregator-repository.ts) uses `ON CONFLICT DO NOTHING`; the service hashes raw bytes and conflicts if an existing event identity has different bytes. This is durable deduplication design, not exactly-once delivery. Partner replay identity/byte stability is unconfirmed. |
| Event claims and recovery | `FENCED_IN_SOURCE; RUNTIME_BLOCKED_SAFE_DATABASE_UNAVAILABLE` | Migration 036 adds nullable `claim_id` for compatibility with existing event rows. Every successful atomic, restaurant-scoped claim/reclaim sets a fresh PostgreSQL UUID. Success/failure updates require event ID, restaurant ID, PROCESSING status, and that claim UUID; stale workers therefore cannot overwrite a newer claim's outcome. Existing legacy rows receive an ID on their next successful claim. Prompt 079 reran database-free regression suites but could not provision an explicitly isolated disposable PostgreSQL database: Docker engine was unavailable, and the running Windows PostgreSQL service could not be verified as task-isolated. No migration/runtime scenario was executed. The existing five-minute stale threshold is unchanged and is not represented as a partner requirement. |
| Retry policy and worker lifecycle | `SOURCE_VERIFIED; PARTNER_SEMANTICS_UNKNOWN` | Retry count is bounded to at most five; delays use exponential backoff; the worker processes a bounded sequential batch, logs sanitized fixed codes, and supports stop/start lifecycle. It is only constructed with an injected runtime and enabled worker configuration. Provider acknowledgement/redelivery policy, retry-after rules, outage handling, and production alerting are not established. |
| Canonical Order creation/idempotency | `SOURCE_VERIFIED; SYNTHETIC_UNIT_TESTED` | The service submits only the normalized supported order fields and a stable mapping/event-derived idempotency key to existing Orders ingress. Existing Order idempotency handles matching-key races and rejects conflicting payload hashes. Ingress creates an imported Order through the canonical use case; financial values from the provider are not accepted by the normalizer. |
| Order lifecycle and Kitchen | `INTERNAL_SAFEGUARD_VERIFIED; PARTNER_MAPPING_MISSING` | Imported Orders are not auto-placed or confirmed. [Order transitions](../../../server/src/modules/orders/application/services.ts) are constrained; Kitchen [KOT creation](../../../server/src/modules/kitchen/application/use-cases.ts) requires an eligible non-DRAFT Order and a matching active kitchen/station. No automatic Order-to-Kitchen consumer was found. Zomato order-state, rejection, pickup/delivery, return, cancellation and MAC mapping remains unverified. |
| Menu/catalog identity and availability | `PARTNER_WORKFLOW_MISSING` | The normalized order requires internal catalog UUIDs and supports no external item/modifier crosswalk. Internal Catalog availability is not a Zomato stock/menu synchronization workflow. |
| Outlet availability and hours | `PARTNER_WORKFLOW_MISSING` | Internal restaurant/outlet settings do not prove partner status, schedule, serviceability, timing, or temporary-closure synchronization. |
| Financial and post-order reconciliation | `PARTNER_WORKFLOW_MISSING` | No Zomato charge/tax/refund/adjustment contract or reconciliation workflow is verified. Internal Order totals remain platform-calculated; no partner-specific financial authority is established. |
| Operational/rollout readiness | `NOT_EVIDENCED` | No sandbox, certification, test store, production allowlist, partner E2E, measured availability/SLO, incident rota, partner pilot, or rollout approval is evidenced. |

### Public critical-feature status summary

No public Zomato critical feature is established as parity-complete. The feature-level baseline remains the [Critical Feature Gap Analysis](./CRITICAL-FEATURE-GAP-ANALYSIS.md) and [Acceptance Traceability Matrix](./ACCEPTANCE-TRACEABILITY-MATRIX.md). This audit confirms the following group dispositions:

| Feature group | Audit classification | Examples and boundary |
|---|---|---|
| Menu creation, category hierarchy, variants/add-ons, tags, nutrition, images, moderation | `PARTIAL` or `MISSING` | Internal Catalog concepts exist for some fields, but partner publication, moderation, external IDs, and partner readback are not implemented or tested. |
| Price, PC/DC, tax/GST, charge caps, refunds/reconciliation | `PARTIAL; PARTNER_CONTRACT_REQUIRED` | Internal calculation exists; partner authority, exact formulas, rounding, adjustments, financial matching and reconciliation are absent. |
| Category/item/variant availability, schedules, outlet hours/status/timing/serviceability | `PARTIAL` or `MISSING` | Some internal availability/settings concepts exist; no Zomato synchronization, conflict policy, schedule contract, or partner test exists. |
| Order notification, summary, accept/reject, reasons/IOOS, KPT, ready/pickup/delivered | `PARTIAL; PARTNER_CONTRACT_REQUIRED` | A durable synthetic event boundary and internal Orders/Kitchen lifecycle exist; no provider event schema, UI decision workflow, outbound status API, or partner state mapping exists. |
| Returns, post-acceptance cancellation, MAC, complaints, call masking, bulk/logistics, status-fetch/reconciliation | `MISSING; PARTNER_CONTRACT_REQUIRED` | No provider-specific workflow or tested status projection exists. Internal cancellation is not equivalent to a partner return/rejection/MAC action. |
| Separately listed within-six-month features | `MISSING_OR_UNKNOWN` | PC guardrails, menu moderation notifications, and Item Addition Panel remain unimplemented/unverified; partner must confirm applicability and deadline. |
| Partner certification, sandbox, pilot, monitoring and rollout | `NOT_EVIDENCED` | Public onboarding descriptions do not establish this project's access, test results, approvals, support coverage, or eligibility. |

## Risks requiring closure before implementation review

1. Obtain approved, versioned contracts and a written feature/milestone baseline; do not infer partner fields, status enums, signatures, acknowledgement deadlines, or financial rules.
2. Resolve official eligibility, POS/store/outlet/item/modifier identity, sandbox/test-store, credentials, allowlisting, and secure exchange prerequisites through authorized channels.
3. Assign accountable business, Product, Engineering, Security, Legal/Privacy, Finance, and Operations/SRE owners; record approvals separately from reviewer assignments.
4. Design and review explicit external identity crosswalks and operator workflows for unmapped/ambiguous menu items, rejected orders, out-of-stock items, cancellations, returns, complaints, and financial mismatches.
5. Verify atomic conditional claims, stale recovery, old-worker fencing, worker shutdown/restart, failure after Order commit, event retry, and conflicting delivery behavior against an explicitly disposable PostgreSQL database.
6. Before any payload-equivalence change, ask the partner whether retries preserve exact request bytes for an event identity, define event/order ID uniqueness and replay lifetimes, and clarify whether signature verification is over exact bytes or a canonical representation. Until that contract is authorized and reviewed, retain raw-body SHA-256 and changed-byte conflict behavior.
7. Validate the effective rate-limit setting and establish metrics/alerts/runbooks and partner operational obligations before any authorized pilot.

## Dependency path

1. `D-00` discovery-only sponsor authorization and `D-22` business owner.
2. `D-21` reviewer assignment and `D-23` approved secure exchange.
3. Official eligibility, versioned contract, identifiers, test access, and credentials process.
4. Product, Engineering, Security, Privacy, Finance, and Operations decisions and design review.
5. Explicit Phase A re-gate.
6. Separate `D-24` implementation-review authorization.
7. Separately authorized coding, contract tests, partner certification, pilot, and production approvals.

Each arrow is a dependency, not automatic approval. See the [Approval Decision Record](./APPROVAL-DECISION-RECORD.md), [Onboarding Action Checklist](./ONBOARDING-ACTION-CHECKLIST.md), and [Decision Register](./DECISION-AND-DEPENDENCY-REGISTER.md).

## Audit boundary

This is not a penetration test, deployment/configuration audit, database runtime acceptance, legal review, partner certification, or production-readiness attestation. Claim fencing is verified by source inspection and unit-level tests only; actual PostgreSQL locking, migration up/down, row compatibility, and runtime claim-state transitions remain unverified. Claim fencing cannot atomically include an Orders database commit in the event-row claim transaction. Downstream safety continues to depend on canonical Orders idempotency for the stable mapping/event key; exactly-once processing is not claimed. Migration 036 is additive and was not applied during Prompt 079. No provider-specific behavior, credential, mapping activation, or partner access was introduced. The Phase A gate remains `PHASE_A_BLOCKED`.

## Prompt 080 PostgreSQL environment recovery

Prompt 080 and the Prompt 081 recheck could not establish a safe PostgreSQL runtime. Docker CLI 29.8.1 and Compose v5.5.1 are installed in the `desktop-linux` context, but the engine API socket `//./pipe/dockerDesktopLinuxEngine` remains missing, so no container could be created. PostgreSQL 18.6 client tools are installed and the `postgresql-x64-18` Windows service is running; its instance ownership and database isolation remain unverified, so it was not contacted or modified. No database connection, migration, fixture write, or cleanup was performed.

The previous aggregator runtime suite had no dedicated provisioning workflow and silently selected `restaurant_prompt070_aggregator_runtime` when `DB_NAME` was omitted. A Prompt 080-only PostgreSQL compose file and setup guide define the proposed disposable target as `restaurant_prompt080_claim_fencing` at `127.0.0.1:55480`, with a dedicated container, user, volume, and internal network. The runtime suite requires this explicit target and checks the connected database/user and migration-036 schema before fixtures. Prompt 081 added PostgreSQL-backed repository scenarios for normal claim/completion, competing claims, stale reclaim with old success/failure, competing stale recovery, retry exhaustion, terminal fencing, and an isolated migration-036 down/up check that bypasses the migration runner's broad rollback. Existing runtime cases cover duplicate delivery, changed raw bytes, and canonical Orders idempotency. These cases are **authored but not executed** because the target is still unprovisioned and Docker unavailable. The target is **proposed only, not provisioned or verified**. See [Prompt 080 runtime setup](./POSTGRESQL-CLAIM-FENCING-RUNTIME-SETUP.md), [Prompt 080 final report](../../implementation-reports/PROMPT-080-POSTGRESQL-ENVIRONMENT-AND-RUNTIME-ACCEPTANCE-FINAL.md), and [Prompt 081 final report](../../implementation-reports/PROMPT-081-POSTGRESQL-CLAIM-FENCING-TEST-COVERAGE-FINAL.md).
