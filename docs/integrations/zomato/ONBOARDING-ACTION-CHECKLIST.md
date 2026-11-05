# Zomato Internal Onboarding Action Checklist

**As of:** 2026-10-16
**Current Phase A gate:** `PHASE_A_BLOCKED`
**Checklist state:** All gates pending; no action is complete without recorded evidence.

`OWNER_UNASSIGNED` means no accountable person has been evidenced. This checklist is a governance aid, not authorization to contact Zomato. Completing a gate does not automatically approve or enter the next gate. Record actual decisions in the [Approval Decision Record](./APPROVAL-DECISION-RECORD.md), update the [Readiness Status](./READINESS-STATUS.md), and reconcile D-IDs in the [Decision Register](./DECISION-AND-DEPENDENCY-REGISTER.md).

## Gate 0 — Internal discovery authorization

**Entry criteria:** Internal proposal and [approval brief](./INTERNAL-ONBOARDING-APPROVAL-BRIEF.md) available for sponsor review. No prior external activity is assumed.

| Action | Prerequisite | Expected evidence | Owner / status | Completion criteria |
|---|---|---|---|---|
| Record sponsor decision on discovery-only authorization (D-00). | Approval brief submitted to an authorized sponsor. | Attributable, dated approve/reject/defer decision in the decision record or approved internal system. | `OWNER_UNASSIGNED` (Executive/business sponsor) / `PENDING` | Decision scope and exclusions are explicit. Approval permits only the bounded discovery activity stated; rejection/defer keeps contact blocked. |
| Approve disclosure boundary. | D-00 decision under review; Legal/Security consulted where needed. | Written approved statements, materials, recipients and channel limitations; no credentials or confidential system/customer material by default. | `OWNER_UNASSIGNED` (Sponsor; Legal/Security as needed) / `PENDING` | Exact boundary and any conditions are recorded. Until then, no external contact/disclosure. |
| Appoint business onboarding owner (D-22), or record why appointment remains pending. | Sponsor decision. | Named owner’s accepted assignment and authority, or attributable sponsor record explaining deferral and blocking consequence. | `OWNER_UNASSIGNED` (Executive/business sponsor) / `PENDING` | Named owner and escalation path recorded; if deferred, Gate 0 does not authorize external contact. |

**Exit criteria:** D-00 approved with discovery-only scope and disclosure boundary **and** business owner named/accepting. If owner appointment is deferred, record the reason and keep Gate 0 open. This gate authorizes no legal acceptance, form submission, restricted material exchange, implementation, production access or activation.

## Gate 1 — Partner onboarding

**Entry criteria:** Gate 0 exit evidence recorded; designated business owner accepts responsibility.

| Action | Prerequisite | Expected evidence | Owner / status | Completion criteria |
|---|---|---|---|---|
| Request official partner contact/POC and eligibility/onboarding guidance. | Gate 0 complete and external scope permits this contact. | Official contact/assignment evidence and written eligibility or onboarding guidance. | `OWNER_UNASSIGNED` (Business onboarding owner; Zomato POC once assigned) / `PENDING` | Contact is attributable and authorized; eligibility interpretation and governing feature baseline are recorded, or remain expressly unresolved. |
| Determine applicable legal/confidentiality requirements. | Official onboarding guidance; no terms accepted. | Legal decision on NDA/terms applicability and any conditions; signed terms only if separately authorized. | `OWNER_UNASSIGNED` (Legal/Privacy; Business owner) / `PENDING` | Requirement and approval path documented; non-applicability requires evidence. No signing under this checklist. |
| Approve secure document exchange. | Gate 0 disclosure boundary; Legal/Security review; applicable NDA/authorization conditions understood. | D-23 approval identifying channel, recipients, access controls, storage and retention. | `OWNER_UNASSIGNED` (Security and Legal/Privacy) / `PENDING` | Both accountable reviewers approve a secure process; until then, no restricted contract or credential exchange. |

**Exit criteria:** Authorized contact exists; written eligibility/onboarding guidance is recorded; legal/confidentiality obligations are known; secure exchange is approved. Any absent item keeps Gate 1 open.

## Gate 2 — Contract and sandbox discovery

**Entry criteria:** Gate 1 exit criteria met; approved exchange process in place.

| Action | Prerequisite | Expected evidence | Owner / status | Completion criteria |
|---|---|---|---|---|
| Obtain authorized versioned API and operational contract. | POC assigned; approved exchange; legal conditions met. | Versioned API/OpenAPI and schemas, auth/webhook security, acknowledgements/retries/idempotency, errors/limits, version date and source. | `OWNER_UNASSIGNED` (Engineering; Zomato POC) / `PENDING` | Every in-scope operation has schemas/semantics or explicit partner-confirmed unknown; no inference from names. |
| Obtain order, catalog, outlet and post-order behavior. | Authorized contract access. | Written state/action matrix; identifiers/crosswalk rules; menu and availability rules; outlet hours/status; rejection, cancellation, return, complaint and other post-order workflows; financial examples as applicable. | `OWNER_UNASSIGNED` (Engineering/Product/Finance/Operations; Zomato POC) / `PENDING` | Required areas are attributable and versioned; internal-model similarity is not acceptance evidence. |
| Obtain sandbox/test-store access and test procedure, where provided. | Partner indicates environment availability; Security approves access method. | Authorized access instructions, environment/test-store details, fixtures, setup/reset procedure, callback/allowlist guidance and certification scope. | `OWNER_UNASSIGNED` (Engineering/Security; Zomato POC) / `PENDING` | Non-production test process is documented and permitted. If partner provides no sandbox, record that fact and an explicitly approved alternative; do not assume one exists. |

**Exit criteria:** Authorized contract and required order/catalog/outlet/post-order rules are reviewed; sandbox/test-store availability and procedure are evidenced or partner-confirmed unavailable with an approved alternative. Restricted gaps keep Gate 2 open and Phase A blocked.

## Gate 3 — Internal technical and business review

**Entry criteria:** Gate 2 evidence available; D-21 reviewer assignment recorded. Each review is separately approved by its accountable owner.

| Review | Prerequisite | Expected evidence | Owner / status | Completion criteria |
|---|---|---|---|---|
| Product feature-parity decision | Governing partner feature baseline and contract. | Approved scope, launch milestones, staff workflows, acceptance criteria and explicit exclusions. | `OWNER_UNASSIGNED` (Product) / `PENDING` | Every critical requirement has a decision/acceptance measure or a documented partner exception. |
| Engineering design review | Contract, Product decisions, identity rules and Security input. | Reviewed architecture, data/API/UI impacts, failure/reconciliation model, test strategy and unresolved-risk register. | `OWNER_UNASSIGNED` (Engineering) / `PENDING` | Design uses no guessed contracts and preserves tenant/lifecycle/activation safeguards. |
| Security and privacy review | Authorized auth/data contract and approved exchange. | Security threat assessment and privacy/data-flow/retention review, findings and sign-offs. | `OWNER_UNASSIGNED` (Security; Legal/Privacy) / `PENDING` | Required controls and residual risks approved or explicitly block progression. |
| Finance/reconciliation decision | Partner financial contract/examples. | Approved source-of-truth, tax/charge/rounding/mismatch/refund/reconciliation rules. | `OWNER_UNASSIGNED` (Finance) / `PENDING` | Financial scenarios signed off with evidence and accountable owner. |
| Operations/support readiness assessment | Partner service obligations, expected monitoring and rollout stages. | Capacity, on-call/PICs, response definition, SLO measurement, incident runbook, pilot support and rollback assessment. | `OWNER_UNASSIGNED` (Operations/SRE) / `PENDING` | Support capacity and obligations explicitly accepted; no unsupported commitment. |

**Exit criteria:** All applicable reviews have named approvers, dates, supporting artifacts and accepted/mitigated risks. An unresolved mandatory blocker means Gate 3 remains open.

## Gate 4 — Implementation authorization

**Entry criteria:** Gates 0–3 evidence is complete; Phase A has been explicitly re-gated; no mandatory partner or internal blocker is silently waived.

| Action | Prerequisite | Expected evidence | Owner / status | Completion criteria |
|---|---|---|---|---|
| Reconcile contract, critical decisions and remaining risks. | Gates 0–3 evidence. | Updated Contract Inventory and Decision Register; risk acceptance by appropriate decision owners. | `OWNER_UNASSIGNED` (Business onboarding owner; domain approvers) / `PENDING` | Every implementation dependency is closed or explicitly accepted by an authorized owner with rationale and scope. |
| Approve acceptance criteria and test strategy. | Product feature-parity decision and Engineering design. | Traceable acceptance matrix, test data/source, contract tests, runtime/browser, sandbox and partner sign-off criteria. | `OWNER_UNASSIGNED` (Product/Engineering/Security/Operations) / `PENDING` | Measurable criteria, owners and evidence required at each later release gate are approved. |
| Record separate implementation authorization (D-24). | Prior actions complete; sponsor has reviewed risks and scope. | Attributable dated sponsor decision with implementation scope, accountable owner, resources/conditions and explicit exclusions. | `OWNER_UNASSIGNED` (Executive/business sponsor) / `PENDING` | Explicit authorization to proceed with a defined implementation review or implementation scope. A review-only approval does not authorize code unless it expressly says so. |

**Exit criteria:** Written authorization explicitly names what may proceed. Reaching Gate 4 or completing its evidence does not itself authorize coding, production access, pilot, mapping enablement or activation. Those require distinct decisions and release gates.

## Gate transition control

Record the status and evidence for each gate in [Readiness Status](./READINESS-STATUS.md). Do not mark a gate complete from an unanswered question, public process description, draft recommendation or unassigned role. Gate status may change only on new attributable evidence; current Phase A remains `PHASE_A_BLOCKED`.
