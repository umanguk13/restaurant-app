# Prompt 073 — Zomato Critical-Feature Gap Closure Plan

**Overall status: `PLAN_COMPLETE_PLATFORM_GAPS_IDENTIFIED`**
**Assessment date:** 2026-10-16
**Scope:** Evidence-based planning and documentation only.

## Outcome

Created a dependency-aware implementation roadmap, repository capability evidence register, decision/dependency register, and acceptance traceability matrix for the complete public Zomato critical feature list. The plan separates partner-contract discovery, reusable safe platform work, menu/catalog/outlet parity, order lifecycle parity, and certification/pilot/operations.

The status indicates that the planning deliverables identify the verified platform seams and actionable gaps. It does **not** mean that the application implements feature parity, that a partner contract is available, that implementation is approved, or that Zomato has accepted the POS.

## Deliverables

1. [Critical-feature implementation roadmap](../integrations/zomato/CRITICAL-FEATURE-IMPLEMENTATION-ROADMAP.md) — dependency-aware phases, scope, dependencies, expected surfaces, security, test gates, definitions of done and exclusions.
2. [Repository capability evidence](../integrations/zomato/REPOSITORY-CAPABILITY-EVIDENCE.md) — source-level verified behaviors and status for each public critical feature.
3. [Decision and dependency register](../integrations/zomato/DECISION-AND-DEPENDENCY-REGISTER.md) — owners, evidence, risks, required artifacts and blocked phases.
4. [Acceptance traceability matrix](../integrations/zomato/ACCEPTANCE-TRACEABILITY-MATRIX.md) — each official feature mapped to current component, future task, tests, runtime/browser evidence and partner sign-off.

## Evidence and blockers

- The official public critical-feature page was accessible on 2026-10-16. It includes menu, order, outlet and three separately marked “within 6 months” features; all are included in the planning artifacts.
- The official detailed endpoint reference required organization login and displayed “Please login with your organization email ID first” (HTTP 401). Full schemas, authentication/signature, retry/acknowledgement rules, status semantics, financial rules, rate limits, sandbox details and acceptance tests remain partner-contract requirements.
- Repository evidence confirms a reusable provider-neutral aggregator boundary, mapping-derived tenant scope, durable event deduplication, gated mapping activation, bounded opt-in retries, canonical Orders validation and separately authorized Kitchen/KOT flow.
- No Zomato adapter, external catalog identity crosswalk, partner API client, status projection, partner menu/outlet sync or partner certification workflow was verified. Internal concept similarity is not parity.
- Worktree contained unrelated dirty and untracked changes before this Prompt 073 task; none were reverted or cleaned.

**Implementation blocker:** Zomato adapter behavior and production activation remain blocked pending authorized contracts, eligibility/access decisions and internal product/security/finance/operations approvals. Current mapping safeguards must remain in force.

## Changes and validation

- Documentation only; no application code, Orders lifecycle behavior, migrations, mappings or partner configurations changed.
- No application tests or builds were run because implementation was not in scope. Test names and future test gates are cited as coverage plans, not as passing results.
- Validation: `git diff --check` passed for the tracked diff (Git emitted only pre-existing LF/CRLF working-copy warnings); a separate relative-link and whitespace check passed for all five new documents.

## Recommended next step

Run Prompt 074 for **Phase A discovery only**, using an authorized Zomato POC and approved secure document exchange. Close the decisions in the register and update the contract inventory with versioned evidence. Stop for explicit approval before implementing adapter behavior or changing activation gates.
