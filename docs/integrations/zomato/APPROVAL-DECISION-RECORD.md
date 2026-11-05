# Zomato Approval Decision Record

**Purpose:** Capture attributable internal decisions and approvals for onboarding governance.
**Current Phase A gate:** `PHASE_A_BLOCKED`
**Template status:** All records are `PENDING`; no names, signatures, dates, or approvals are inferred.
**Latest reconciliation:** 2026-10-19 (Prompt 089). Prompt 088's disposable PostgreSQL runtime acceptance is technical evidence only and provides no approval evidence. D-00, D-22, D-21, D-23, and D-24 remain pending.

## Instructions

- Complete a record only when the actual decision-maker has made the decision.
- Record evidence in the approved internal system. Link to an artifact rather than copying confidential material into this repository.
- Record decision date, approver identity/role, exact scope, limitations and any dissent/conditions.
- `APPROVED` applies only to the stated scope. A decision to discuss onboarding does not imply legal acceptance, implementation, production access, mapping enablement or launch.
- Keep `PENDING` until attributable evidence is available. Use `REJECTED` or `DEFERRED` only when the actual decision and its evidence are recorded.
- Discovery authorization does **not** authorize adapter implementation, production access or integration activation.

## Record A — Discovery-only authorization

| Field | Value |
|---|---|
| Decision ID | D-00 |
| Decision requested | Authorize official Zomato POS onboarding discussions for discovery only. |
| Decision scope and exclusions | Scope: official contact to request onboarding/eligibility guidance and authorized partner process. Excludes accepting/signing legal terms, submitting forms, sending confidential information or credentials, committing dates/SLOs, adapter implementation, production access, mapping enablement and activation. |
| Decision owner and role | `OWNER_UNASSIGNED` — Executive/business sponsor |
| Decision status | `PENDING` |
| Decision date | `NOT_RECORDED` |
| Supporting evidence | [Internal onboarding approval brief](./INTERNAL-ONBOARDING-APPROVAL-BRIEF.md); no attributable sponsor decision is present in reviewed repository evidence. |
| Conditions or limitations | Must define the permitted external contact/disclosure boundary. Any NDA, restricted-document access, external form, implementation or production step requires separate approval. |
| Approved disclosure boundary | `PENDING` — no external disclosure is authorized by this template. |
| Next action and responsible role | Sponsor to approve/decline this record and identify permitted contact/disclosure limits; `OWNER_UNASSIGNED` (Executive/business sponsor). |
| Reviewer or approver evidence | `NOT_PROVIDED` — record approver name/role, dated approval and authorized internal evidence reference when decided. |

## Record B — Appointment of business onboarding owner

| Field | Value |
|---|---|
| Decision ID | D-22 |
| Decision requested | Appoint a named accountable business onboarding owner to coordinate authorized discovery, maintain evidence/decisions and escalate blockers. |
| Decision scope and exclusions | Coordination authority only as expressly delegated. Does not confer authority to approve legal terms, technical design, spend, implementation, production service levels or activation. |
| Decision owner and role | `OWNER_UNASSIGNED` — Executive/business sponsor |
| Decision status | `PENDING` |
| Decision date | `NOT_RECORDED` |
| Supporting evidence | [Owner and approval matrix](./ONBOARDING-OWNER-AND-APPROVAL-MATRIX.md); no appointment evidence is recorded. |
| Conditions or limitations | Appointment should follow discovery authorization and specify scope, escalation path and delegated authority. |
| Approved disclosure boundary | `PENDING` — defined by Record A; no disclosure authorized until approved. |
| Next action and responsible role | Sponsor to name the owner and record acceptance/authority; `OWNER_UNASSIGNED` (Executive/business sponsor). |
| Reviewer or approver evidence | `NOT_PROVIDED` — retain dated assignment and owner acceptance in the approved internal record. |

## Record C — Assignment of cross-functional reviewers

| Field | Value |
|---|---|
| Decision ID | D-21 |
| Decision requested | Assign accountable Product, Engineering, Security, Legal/Privacy, Finance and Operations/SRE reviewers for their separate decisions. |
| Decision scope and exclusions | Names reviewers and decision responsibilities only; it does not constitute approval of a contract, design, finances, legal terms, operations, implementation or launch. |
| Decision owner and role | `OWNER_UNASSIGNED` — Executive sponsor / business onboarding owner, as delegated |
| Decision status | `PENDING` |
| Decision date | `NOT_RECORDED` |
| Supporting evidence | [Owner and approval matrix](./ONBOARDING-OWNER-AND-APPROVAL-MATRIX.md); all reviewer roles remain unassigned in current evidence. |
| Conditions or limitations | Assigning a reviewer is not the same as that reviewer's later approval. Capture each approval separately against reviewed evidence. |
| Approved disclosure boundary | `PENDING` — governed by Record A and any Legal/Security approval. |
| Next action and responsible role | After Records A and B, complete reviewer assignments and obtain acceptance; `OWNER_UNASSIGNED` (Business onboarding owner). |
| Reviewer or approver evidence | `NOT_PROVIDED` — record each assignment, scope, accepted responsibility and date in approved internal records. |

## Record D — Secure partner-document exchange process

| Field | Value |
|---|---|
| Decision ID | D-23 |
| Decision requested | Approve an authorized method, recipients, access controls and retention rules for partner documents and any sensitive material. |
| Decision scope and exclusions | Approves a document/secret-handling process only. Does not itself authorize receiving or using credentials, signing an NDA, disclosing project/customer data, or accepting partner terms. |
| Decision owner and role | `OWNER_UNASSIGNED` — Security and Legal/Privacy, with business sponsor authority as required |
| Decision status | `PENDING` |
| Decision date | `NOT_RECORDED` |
| Supporting evidence | Prompt 074 found no approved secure exchange process; see [Phase A discovery result](./PHASE-A-PARTNER-DISCOVERY-RESULT.md). |
| Conditions or limitations | Confirm NDA/authorization prerequisites, recipient access, storage location, retention/deletion and incident handling before restricted exchange. Never store credentials, tokens or keys in this repository. |
| Approved disclosure boundary | `PENDING` — no channel or recipient is approved by this template. |
| Next action and responsible role | Security and Legal/Privacy to jointly propose and approve channel/handling rules after internal discovery authorization; `OWNER_UNASSIGNED`. |
| Reviewer or approver evidence | `NOT_PROVIDED` — record dated Security and Legal/Privacy approval and process reference. |

## Record E — Later authorization for implementation review

| Field | Value |
|---|---|
| Decision ID | D-24 |
| Decision requested | Authorize a defined implementation-readiness review after required Phase A contract and internal review evidence is available. |
| Decision scope and exclusions | Review only: assess an implementation proposal/design and decide whether separate coding authorization should be considered. Does not authorize coding, migrations, credentials, production access, mapping enablement, pilot or activation. |
| Decision owner and role | `OWNER_UNASSIGNED` — Executive/business sponsor with required domain approvers |
| Decision status | `PENDING` |
| Decision date | `NOT_RECORDED` |
| Supporting evidence | [Phase A discovery result](./PHASE-A-PARTNER-DISCOVERY-RESULT.md) currently records `PHASE_A_BLOCKED`; no implementation-review authorization evidence exists. |
| Conditions or limitations | Do not consider until eligibility/baseline, versioned contract, security/legal/privacy, product, finance and operations decisions, sandbox/testing plan and unresolved risk acceptance are evidenced; Phase A must be explicitly re-gated. |
| Approved disclosure boundary | Not applicable to implementation review; any external disclosure remains governed by separate approval. |
| Next action and responsible role | Keep pending; reopen only after Phase A evidence and domain reviews are complete; `OWNER_UNASSIGNED` (Executive/business sponsor). |
| Reviewer or approver evidence | `NOT_PROVIDED` — later record sponsor decision, approver evidence, exact review scope and date. |

## Decision log

| Decision ID | Status | Evidence reference | Last reviewed |
|---|---|---|---|
| D-00 | `PENDING` | No attributable decision recorded; Prompt 088 did not authorize discovery contact. | 2026-10-19 |
| D-22 | `PENDING` | No attributable appointment recorded; no owner acceptance evidenced. | 2026-10-19 |
| D-21 | `PENDING` | No attributable reviewer assignment recorded; technical test results are not reviewer assignments. | 2026-10-19 |
| D-23 | `PENDING` | No approved secure exchange evidence recorded. | 2026-10-19 |
| D-24 | `PENDING` | Phase A is blocked; no implementation-review authorization recorded. | 2026-10-19 |
