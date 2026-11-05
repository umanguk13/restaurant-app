# Prompt 074 — Zomato Partner Contract Discovery & Phase A Decision Closure

**Phase A gate: `PHASE_A_BLOCKED`**
**Assessment date:** 2026-10-16
**Scope:** Documentation-only partner discovery, dependency verification and current source safeguard review.

## Summary

Phase A did not reach implementation review. No authorized Zomato POC, onboarding/eligibility decision, issued POS ID, executed NDA, approved document exchange, sandbox/test store, API credentials, webhook registration, allowlisting record, or internal product/security/finance/legal/operations approval is evidenced in the reviewed project documents.

The public onboarding pages describe a process and some required configuration topics; they do not prove that the project has partner access. The detailed endpoint reference remains organization-login gated based on the existing documented 401 result. No restricted page was accessed, no external contact was made, and no partner API was called.

## Deliverables and files changed

Created:

1. [Phase A Partner Discovery Result](../integrations/zomato/PHASE-A-PARTNER-DISCOVERY-RESULT.md) — partner evidence classification, 12-area contract disposition, directly reviewed safeguards, Phase A gate and precise exit conditions.
2. [External Partner Questionnaire](../integrations/zomato/PARTNER-QUESTIONNAIRE-EXTERNAL.md) — questions prepared for an approved partner exchange without secrets or internal confidential notes.
3. This final report.

Updated:

- [Partner Questions](../integrations/zomato/PARTNER-QUESTIONS.md) — prioritized questions with purpose, required evidence, owner and blocked decision.
- [Decision and Dependency Register](../integrations/zomato/DECISION-AND-DEPENDENCY-REGISTER.md) — owner assignment status, evidence status, dependencies/risks, next action and exit criteria, separating partner confirmations from internal approvals.
- [Implementation Roadmap](../integrations/zomato/CRITICAL-FEATURE-IMPLEMENTATION-ROADMAP.md) — Phase A checkpoint and gate.

Reviewed but not changed:

- [Contract Inventory](../integrations/zomato/CONTRACT-INVENTORY.md) — no new official or authorized partner contract evidence was available, so its content was not changed. The 12 required areas and current status are reconciled in the Phase A result.

Other requested readiness, mapping, gap analysis, capability evidence, acceptance traceability, Prompt 072 and Prompt 073 documents were read. Their existing claims were not treated as a substitute for direct source verification.

## Source safeguard verification

Direct source review confirmed that:

- Provider capability defaults for Zomato are `CONTRACT_PENDING` and false.
- Mapping creation writes `enabled: false` and `credentialReference: null`; the API update schema does not accept a credential reference, and every enablement request currently returns 409. The route does not dynamically check adapter/resolver availability.
- The webhook route requires captured raw bytes and is unavailable with 503 unless repository and explicitly injected runtime (adapter plus valid Orders ingress) are configured. The service checks provider capability, an enabled persisted mapping, then verifies headers/raw body before normalization.
- Organization/workspace/restaurant/outlet scope and Orders actor attribution derive from the persisted mapping, not request body tenant fields.
- Event identity is unique per mapping, payload digest changes conflict, event claims/attempt counts are bounded, and the retry worker is opt-in.
- No Zomato-specific adapter file was found under `server/src`; default app construction does not inject the optional aggregator runtime. Deployment-specific injection outside reviewed source is not evidenced.

Source paths and qualifications are in the [Phase A result](../integrations/zomato/PHASE-A-PARTNER-DISCOVERY-RESULT.md). No safeguard was changed.

## Decisions closed / open

**Closed:** None. A recommended design or public process description is not a decision. No approval or partner contract artifact exists to close an item.

**Open / blocking:** Eligibility and feature baseline; assigned POC and POS/store identifiers; NDA and approved exchange; versioned schemas; auth/credentials/signatures; webhook acknowledgement/retry/idempotency/order; lifecycle/rejection/cancellation/MAC/return; catalog/menu/outlet identifiers and behavior; financial/tax rules; privacy/retention; rate limits/SLO/on-call; sandbox and certification; product, security, finance, legal/privacy and operations approval. The detailed register is in [Decision and Dependency Register](../integrations/zomato/DECISION-AND-DEPENDENCY-REGISTER.md).

## Phase A gate and exit conditions

The gate is `PHASE_A_BLOCKED`, not `PHASE_A_READY_FOR_IMPLEMENTATION_REVIEW`. Mandatory partner-controlled access and contract artifacts are unavailable and internal approvals remain unassigned/unrecorded. Exit requires the items listed in the Phase A result: eligibility/baseline, authorized versioned contract, identifiers, legal/security/privacy approvals, sandbox/test access, internal product/operations and finance decisions, and recorded evidence-linked decision closure.

This status does not authorize implementation or production activation. The adapter and partner integration remain not live and not production-ready.

## Validation and limitations

- `git diff --check` passed. Any Git LF/CRLF warnings were pre-existing and unrelated.
- No dedicated Markdown/link validation script was found in the package scripts; a custom check passed for relative Markdown links, whitespace and final newlines across all six changed/new Prompt 074 documents.
- A secret-pattern scan and manual review checked the deliverables for credentials/tokens/private keys, unsupported partner claims and inconsistent gate statuses. No secrets were included; all gate statements select `PHASE_A_BLOCKED` and mention implementation review only as an unmet exit state.
- No migrations, seed operations, environment changes, application tests, live endpoints, onboarding forms, external messages or partner data exchange were used.
- Worktree was already broadly modified and contained untracked files before this task. No unrelated files were reverted or cleaned. The requested documentation-only scope was respected.
- Public partner-process statements are attributed to existing public-source evidence dated 2026-10-16. No claim of having freshly revalidated restricted content is made.

## Recommended next action

Obtain internal authorization to initiate official onboarding and assign a business owner; then request a Zomato POC, written eligibility decision and approved secure exchange process. Do not implement adapter behavior until the required contract and approvals are evidenced and Phase A is explicitly re-gated.
