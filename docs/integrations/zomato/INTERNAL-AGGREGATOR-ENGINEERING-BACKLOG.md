# Internal Aggregator Engineering Backlog

**Assessment date:** 2026-10-19
**Current organizational gate:** `PHASE_A_BLOCKED`
**Backlog status:** Internal planning only; no implementation authorization
**Repository revision inspected:** `c71413f`
**Providers in scope:** Zomato and Swiggy

## Gate and authorization boundary

Prompt 090 is `DECISION_INTAKE_READY_AWAITING_SPONSOR`. The canonical decision register and Prompt 090 report still show D-00, D-22, D-21, D-23, and D-24 as pending/not provided. The organizational Phase A gate therefore remains `PHASE_A_BLOCKED`.

This backlog is a source-backed planning artifact only. It does not authorize external contact, partner document or credential exchange, application changes, adapter implementation, database changes, mapping enablement, production configuration, certification, or rollout. The provider capability flags must remain disabled: inspected source lists both ZOMATO and SWIGGY as `CONTRACT_PENDING` with all four capabilities false.

## Evidence inspected and worktree context

Reviewed:

- [Prompt 090 final report](../../implementation-reports/PROMPT-090-EXECUTIVE-DECISION-INTAKE-FINAL.md)
- [Critical-feature implementation roadmap](./CRITICAL-FEATURE-IMPLEMENTATION-ROADMAP.md)
- [Repository capability evidence](./REPOSITORY-CAPABILITY-EVIDENCE.md)
- [Decision and dependency register](./DECISION-AND-DEPENDENCY-REGISTER.md)
- [Acceptance traceability matrix](./ACCEPTANCE-TRACEABILITY-MATRIX.md)
- [Phase A technical readiness audit](./PHASE-A-TECHNICAL-READINESS-AUDIT.md)
- [Technical acceptance test plan](./TECHNICAL-ACCEPTANCE-TEST-PLAN.md)
- Provider contract and capability flags in [aggregators.ts](../../../server/src/modules/integration/domain/aggregators.ts)
- Ingress and retry processing in [aggregator-webhooks.ts](../../../server/src/modules/integration/application/aggregator-webhooks.ts) and [aggregator-retry-worker.ts](../../../server/src/modules/integration/application/aggregator-retry-worker.ts)
- Mapping, webhook, event-list, and retry routes in [routes.ts](../../../server/src/modules/integration/presentation/routes.ts)
- Event persistence in [aggregator-repository.ts](../../../server/src/modules/integration/infrastructure/aggregator-repository.ts) and [migration 034](../../../server/src/modules/integration/infrastructure/migrations/034-create-aggregator-foundation.ts)
- [Aggregator webhook unit tests](../../../server/tests/unit/aggregator-webhooks.test.ts), [retry-worker unit tests](../../../server/tests/unit/aggregator-retry-worker.test.ts), and [PostgreSQL runtime tests](../../../server/tests/integration/aggregator.postgres.runtime.test.ts)
- The existing operator surface in [aggregator-operations.component.ts](../../../client/src/app/features/integrations/aggregator-operations.component.ts) and [integration OpenAPI definitions](../../../server/src/infrastructure/openapi/integration.openapi.ts)

The worktree is not clean: it contains extensive pre-existing modified and untracked files. The inspected aggregator source and tests are themselves untracked user work. They were read only and preserved; no files were staged, reset, cleaned, or committed. The commit identifier is the repository `HEAD` at inspection time; this is not a claim that the untracked work is represented by that commit.

Prompt 088's reported 12/12 disposable PostgreSQL runtime pass and associated internal test/build evidence are acknowledged as technical evidence only, as summarized in the repository evidence and test plan. No tests, migrations, runtime fixtures, external calls, or partner tests were run for this audit.

## Backlog classification and source-backed inventory

Priority is relative planning priority, not authorization or a commitment to start blocked work. Acceptance criteria are evidence requirements for a future task; they are not claimed as complete.

| ID | Status | Purpose and verified current state / exact gap | Proposed deliverable | Dependencies | Priority | Acceptance criteria |
|---|---|---|---|---|---|---|
| S-01 | `SAFE_INTERNAL_WORK` | Improve operator/engineering interpretation of the current event ledger. The repository persists and exposes event status, attempt counts, timestamps, error class/code, and order linkage; it has a protected operator view. The roadmap calls for operational visibility, but no aggregator-specific field-to-diagnostic/runbook matrix or agreed alert definitions are evidenced. | Documentation-only observability requirements matrix mapping existing fields to diagnostic questions, candidate metric definitions, and missing signals. Keep thresholds, on-call routing, and SLOs explicitly `TBD` pending domain approval. | None to draft; D-21/D-18 and operations review before adopting thresholds or ownership. | P1 | Source links support each existing signal; gaps are distinguished from available data; no threshold, SLO, owner, alert, or production behavior is represented as approved. |
| S-02 | `SAFE_INTERNAL_WORK` | Establish a factual data inventory before retention decisions. Migration 034 stores account references, external event IDs/types, payload SHA-256, normalized order data, event outcomes, errors, attempts, and timestamps. Successful and terminal event processing clears `normalized_order`; retryable events may retain it. No aggregator-specific retention/archive schedule is evidenced. | Documentation-only data-flow and retention decision worksheet listing persisted fields, lifecycle, API exposure, deletion behavior, and unanswered retention/access questions. Do not choose a retention duration or change data handling. | None to inventory; D-21 and Security/Legal/Privacy approval before policy or retention changes. | P1 | Field inventory is linked to source; known exposure/deletion behavior is stated; unknown policy decisions are explicit; no new data collection, retention period, migration, or deletion is introduced. |
| I-01 | `ALREADY_IMPLEMENTED` | Provider-neutral inbound event boundary exists: injected adapter verification precedes normalization; raw bytes are required and body size is capped; no adapter fails closed. Unit tests cover unverified and no-adapter behavior. This is not provider verification. | No backlog implementation item. Preserve the existing boundary. | Partner-specific verification remains C-01 and requires internal authorization/security review. | — | Not applicable; existing code and tests are evidence only. |
| I-02 | `ALREADY_IMPLEMENTED` | Durable event identity, payload digest conflict detection, claim fencing, bounded retries, and stale-claim recovery exist in source. Prompt 088 reports disposable PostgreSQL acceptance for the runtime scenarios; it is not partner certification. | No backlog implementation item. Preserve these semantics unless a separately approved, contract-backed design requires change. | Partner delivery/replay semantics remain C-02; changes need D-24 and contract/security review. | — | Not applicable; existing code and tests are evidence only. |
| I-03 | `ALREADY_IMPLEMENTED` | Provider mapping creation is disabled by default, credential reference input is not accepted by the route, safe responses expose a configured boolean only, and enabling mappings is rejected. | No backlog implementation item. Do not weaken the guard. | Any future activation requires reviewed adapter/resolver, partner contract and separate authorization. | — | Not applicable; existing code is evidence only. |
| I-04 | `ALREADY_IMPLEMENTED` | A restaurant-scoped operator surface lists mapping/event metadata and eligible retry actions; API/OpenAPI omit normalized payload data and credential values. This is not a staffed production support or monitoring system. | No backlog implementation item for the existing UI/API. Production monitoring and support remain R-02. | Operational approval and measured deployment evidence remain outstanding. | — | Not applicable; existing surface is evidence only. |
| C-01 | `BLOCKED_ON_PARTNER_CONTRACT` | Provider authentication, signature coverage, replay protection, key lifecycle, and environment separation are not specified by an authorized partner artifact. The generic verifier interface is not a Zomato/Swiggy verifier. | After authorized versioned security contract and fixtures are obtained, specify provider verification and test cases. | D-00/D-22 before authorized contact; D-21/D-23 before relevant review/exchange; partner security specification (D-02/D-04); Security approval. | P0 after gates | Every implemented rule traces to a versioned partner specification and Security approval; fixtures cover valid, invalid, replay, rotation/revocation, and environment cases; no guessed semantics. |
| C-02 | `BLOCKED_ON_PARTNER_CONTRACT` | Acknowledgement, rejection, redelivery, ordering, event identity, timeouts, error codes, rate limits, retries, and outbound status/command semantics are partner-defined and not evidenced. Internal retry behavior is not provider behavior. | Contract-backed event/command semantics and status/action mapping proposal. | D-02/D-05/D-06 and authorized partner answers; Product/Operations/Engineering review under D-21; D-24 before implementation review. | P0 after gates | Versioned contract answers or explicit unresolved items are recorded; each supported transition/error has an owner and test case; no partner behavior is inferred from generic code. |
| C-03 | `BLOCKED_ON_PARTNER_CONTRACT` | Internal catalog items/modifiers exist, but external category/item/variant/add-on identities, crosswalk rules, publication/update/delete behavior, moderation, and readback are not verified. | Contract-backed catalog identity/crosswalk and synchronization design. | D-02/D-03/D-08; D-21 Product/Catalog/Engineering review; D-23 for restricted documents; D-24 before implementation review. | P1 after gates | Partner IDs, hierarchy, lifecycle, versioning, and failure behavior are attributable and reviewed; ambiguous identities fail closed in the eventual design. |
| C-04 | `BLOCKED_ON_PARTNER_CONTRACT` | Internal availability concepts do not define partner item/category schedules, outlet hours/status, serviceability, timezone, holiday, or conflict ownership. No partner sync workflow is verified. | Contract-backed availability and outlet-state behavior matrix. | D-02/D-09/D-10; Product/Operations review under D-21; partner test cases/environment as specified. | P1 after gates | Contract defines states, timing, timezone, precedence, and recovery; all unknowns remain explicit; eventual tests trace to approved cases. |
| C-05 | `BLOCKED_ON_PARTNER_CONTRACT` | Internal totals/tax primitives do not define partner price/charge/tax/rounding/refund/settlement authority or reconciliation. No partner financial examples/rules are evidenced. | Partner-evidence-backed financial reconciliation specification. | D-02/D-07 and relevant partner answers; Finance/Legal/Privacy review; D-21 and D-23; D-24 before implementation review. | P0 after gates | Approved sample cases cover applicable charges, tax, rounding, mismatch, refund/adjustment, and source of truth; no partner financial rule is invented. |
| G-00 | `BLOCKED_ON_INTERNAL_DECISION` | D-00 is pending: no attributable sponsor decision defines discovery authorization, channel, disclosure boundary, exclusions, conditions, expiry, or revocation. | Obtain and record the actual sponsor decision. | Executive/business sponsor decision. | P0 | Decision evidence meets the canonical record's identity, authority, date, scope, outcome, and evidence requirements. |
| G-22 | `BLOCKED_ON_INTERNAL_DECISION` | D-22 is pending: no named business owner, acceptance, delegated scope, limits, or escalation route is evidenced. | Obtain and record an accepted owner appointment. | Executive/business sponsor; appointment does not itself authorize partner contact. | P0 | Attributable dated appointment and named owner's acceptance are recorded with authority and limits. |
| G-21 | `BLOCKED_ON_INTERNAL_DECISION` | D-21 is pending: named, accepting Product, Engineering, Security, Legal/Privacy, Finance, and Operations/SRE reviewers are not evidenced. | Assign reviewers and record scope/acceptance. | D-22 owner appointment and sponsor accountability. | P1 | Required reviewers or an explicit documented hold are recorded; assignment is not treated as domain approval. |
| G-23 | `BLOCKED_ON_SECURITY_OR_DOMAIN_APPROVAL` | D-23 is pending: no approved secure exchange channel, recipients, access controls, storage, retention, or joint Security/Legal approval is evidenced. | Approve the handling process before exchanging restricted partner documents or credentials. | D-00/D-22; D-21 Security and Legal/Privacy assignments; applicable legal conditions. | P0 before restricted exchange | Dated Security and Legal/Privacy approval identifies approved channel, recipients, access, storage, retention, and limits; no secrets are placed in this repository. |
| G-24 | `BLOCKED_ON_INTERNAL_DECISION` | D-24 is pending: there is no separate sponsor authorization for implementation-readiness review. It is not coding or production authorization. | Request a separately scoped implementation-review decision only after Phase A evidence and required reviews are complete. | Phase A re-gate; reviewed partner contract; domain decisions and risk dispositions; Executive/business sponsor and domain approvers. | P0 before implementation review | Attributable decision precisely states review scope; coding, credentials, activation, certification, pilot, and rollout remain separately gated. |
| R-01 | `BLOCKED_ON_SECURITY_OR_DOMAIN_APPROVAL` | No approved credential resolver, production credentials, key rotation/revocation process, or production registration is evidenced. The repository intentionally rejects credential-reference input and mapping enablement. | Design and approve secret handling and production provisioning only after contract/security review; never store values in source or this backlog. | Partner auth contract (C-01); D-21/D-23; Security/Legal approval; D-24 and later explicit production authorization. | P0 before production | Secret lifecycle, scoped access, audit, rotation, revocation, and recovery are approved and independently tested; no production secret appears in repository or logs. |
| R-02 | `BLOCKED_ON_SECURITY_OR_DOMAIN_APPROVAL` | Generic logging/retry infrastructure and operator event inspection exist, but no staffed aggregator on-call owner, approved measurable SLO, alert routing, support escalation, or aggregator runbook exercise is evidenced. | Establish reviewed ownership, alert/runbook and measured service objectives after the event contract and capacity are known. | D-18/D-17; D-21 Operations/SRE and sponsor; partner definitions where applicable. | P1 before pilot | Named staffed rota, approved measurable objectives, alert ownership, incident/escalation and recovery exercise evidence exist; generic metrics alone do not pass. |
| R-03 | `BLOCKED_ON_CERTIFICATION_OR_RELEASE_GATE` | No partner eligibility, sandbox/test-store, certification, pilot, rollback, or rollout approval is evidenced. | Execute only partner-authorized certification and later release gates when prerequisites are independently satisfied. | D-00/D-22/D-21/D-23; partner eligibility, contract and test access; D-24; separate security, finance, operations, pilot and release approvals. | P0 before release | Partner and internal acceptance artifacts, approved pilot scope, support/rollback plan, and explicit rollout authorization exist. |
| R-04 | `INSUFFICIENT_EVIDENCE` | Repository source does not establish effective deployed settings for rate limits, runtime registration, secrets, metrics/alerts, network policy, or production support. The technical audit explicitly does not infer deployment state. | Obtain authorized deployment/configuration evidence only as part of a separately approved readiness assessment. | Internal authorization and accountable deployment/security/operations owners; no inference from source defaults. | P1 before readiness claim | Each relevant deployed setting and its evidence source are verified; unknowns remain `NOT_VERIFIED`; no production access or changes are made by this backlog. |

## Safe internal work — recommended next engineering tasks

Only two tasks are supported as genuinely independent of partner access and current implementation authorization. Both are documentation/design outputs and deliberately stop short of policy approval or behavior changes.

1. **S-01 — Event-ledger observability requirements matrix (P1).** The implementation already exposes event outcome metadata and offers scoped inspection/retry. A field-to-diagnostic and missing-signal matrix avoids duplicating those features while preparing actionable requirements. Alert thresholds, SLOs, routing, and ownership remain unapproved and must not be set by this task.
2. **S-02 — Aggregator persisted-data and retention decision worksheet (P1).** The migration and service expose what is persisted and when normalized order data is cleared, but no aggregator-specific retention schedule was found. A factual inventory can be prepared internally; Security/Legal/Privacy must decide policy before any retention behavior changes.

No provider-neutral test backlog item is recommended from this audit: focused unit tests and the Prompt 088 disposable PostgreSQL runtime suite already exercise the established boundaries and recovery behavior. No new test gap was demonstrated that can be specified without duplicating existing coverage or depending on partner semantics.

## Partner-contract-dependent work

The C-01–C-05 rows are blocked until attributable, authorized partner artifacts exist. Do not design Zomato/Swiggy signatures, acknowledgement/retry behavior, lifecycle mapping, menu identifiers, outlet schedules, financial formulas, or certification assertions from public feature names or internal models. Obtain the relevant versioned contract/answers only after the required governance and secure-exchange gates.

## Governance dependencies and decision map

| Decision | Current state per Prompt 090 / canonical register | Unblocks | Accountable role / required evidence |
|---|---|---|---|
| D-00 | `PENDING`; no attributable authorization | Bounded discovery only, within approved channels and disclosure limits | Executive/business sponsor; dated decision, scope/exclusions, channel, conditions and expiry/review evidence |
| D-22 | `PENDING`; owner unassigned and no acceptance | Accountable internal coordination; does not alone permit partner contact | Executive/business sponsor; named role, accepted appointment, scope, limits, escalation |
| D-21 | `PENDING`; reviewers unassigned | Responsible review of partner and internal evidence | Appointed business owner/sponsor; named reviewer scope and acceptance |
| D-23 | `PENDING`; no secure exchange approved | Restricted document exchange, once independently authorized | Security and Legal/Privacy; approved channel, recipients, controls, storage and retention |
| D-24 | `PENDING`; Phase A blocked | A separately scoped implementation-readiness review only | Executive/business sponsor with domain reviewers; contract, risk, review/test plan and gate evidence |

Dependency sequence: D-00 plus accepted D-22 → D-21 assignments and D-23 approval as relevant → authorized partner eligibility/contract discovery → review of actual partner artifacts → explicit Phase A re-gate → D-24 review authorization → any separately approved implementation → partner certification → separately approved pilot and production release. D-00 alone does not authorize implementation; D-22 alone does not authorize partner contact. D-24 does not authorize coding or activation.

## Operational and production gates

Production credentials/resolver, production registration, observability activation, on-call/support, SLO commitments, certification, pilot, rollback, and rollout are distinct later gates. They require accountable Security, Legal/Privacy, Finance, Product, Operations/SRE, release, and executive decisions as applicable. The existence of sanitized logs, an event ledger, metrics for other platform modules, or bounded retry functionality is not evidence of production readiness. Runtime acceptance is internal technical evidence and does not satisfy these gates.

## Explicit non-goals while Phase A is blocked

- No Zomato/Swiggy adapter, provider-specific verifier, mapper, status command, catalog synchronization, or financial workflow.
- No changes to provider capability flags, mapping activation restrictions, webhook behavior, retries, migrations, database fixtures, or production configuration.
- No partner contact, external request, credential use, legal acceptance, contract interpretation, certification, or pilot.
- No invented partner schemas, acceptance criteria, eligibility, contacts, approvals, owners, operational staffing, or service targets.
- No claim that this backlog advances Phase A or authorizes Prompt 092 work.

## Status count

This inventory contains 20 classified rows: `SAFE_INTERNAL_WORK` 2; `ALREADY_IMPLEMENTED` 4; `BLOCKED_ON_PARTNER_CONTRACT` 5; `BLOCKED_ON_INTERNAL_DECISION` 4; `BLOCKED_ON_SECURITY_OR_DOMAIN_APPROVAL` 3; `BLOCKED_ON_CERTIFICATION_OR_RELEASE_GATE` 1; `INSUFFICIENT_EVIDENCE` 1.

## Canonical governance references

- [Decision and dependency register](./DECISION-AND-DEPENDENCY-REGISTER.md)
- [Approval decision record](./APPROVAL-DECISION-RECORD.md)
- [Readiness status](./READINESS-STATUS.md)
- [Prompt 090 intake package](./EXECUTIVE-DECISION-INTAKE-PROMPT-090.md)
- [Prompt 090 final report](../../implementation-reports/PROMPT-090-EXECUTIVE-DECISION-INTAKE-FINAL.md)
