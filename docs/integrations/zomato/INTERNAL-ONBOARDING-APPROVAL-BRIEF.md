# Internal Approval Brief — Initiating Zomato POS Onboarding

**Prepared:** 2026-10-16
**Approval-pack status:** `APPROVAL_PACK_READY`
**Internal approval status:** Not granted / not evidenced
**Phase A status:** `PHASE_A_BLOCKED`

## Decision requested

Authorize the organization to **initiate official Zomato POS onboarding discussions** through Zomato's official process, and designate an accountable business onboarding owner with authority to coordinate internal reviewers and maintain the decision record.

This request is limited to discovery and onboarding discussions. It does not authorize accepting legal terms, submitting external forms, sharing confidential project information, committing to delivery dates or production service levels, implementing an adapter, enabling a mapping, or activating a live integration. Any such step requires its own approval.

## Business objective and expected customer value

**Objective (proposal):** Determine whether an official Zomato POS integration is commercially and operationally appropriate, and—if eligibility, contract and internal readiness are established—evaluate a future integration that can help restaurant customers manage Zomato menu/outlet operations and incoming orders from their POS workflow.

**Expected customer value (hypothesis, not measured):**

- Reduce duplicate manual handling of marketplace orders and restaurant workflows.
- Improve visibility of order, menu, stock and outlet status from the POS.
- Help staff respond consistently to order events and operational exceptions.
- Provide a clearer support and reconciliation workflow for participating restaurants.

These are potential benefits only. No customer research, demand validation, savings measurement, partner acceptance, or commercial case was evidenced in the reviewed project documents. The business sponsor should validate target customers, expected adoption, costs, and success measures before a build commitment.

## Evidence-based current state

### Verified project/repository facts

- The current repository has provider-neutral aggregator foundations: provider capability contracts, persisted restaurant/outlet mapping, webhook verification boundary, durable event deduplication and bounded retry mechanisms.
- Zomato is contract-pending with capability flags false; mappings are created disabled. Current routes reject attempts to enable mappings and do not accept credential-reference input.
- The webhook route requires captured raw bytes and an explicitly configured adapter plus Orders ingress. Event scope is derived from a persisted mapping. Imported Orders remain subject to the existing Orders lifecycle; Kitchen work is separate.
- Existing Catalog, Orders and Kitchen components provide internal capabilities, but these do not establish Zomato compatibility or feature parity.
- No Zomato-specific adapter or partner configuration was found under the reviewed server source. The default app construction does not inject an aggregator runtime.
- Repository documentation identifies significant Zomato feature gaps, including provider menu/outlet synchronization, external identity crosswalks, order status/rejection/cancellation workflows, partner authentication and contract-compatible reconciliation.

Source details and scope limits are in the [Phase A discovery result](./PHASE-A-PARTNER-DISCOVERY-RESULT.md), [repository capability evidence](./REPOSITORY-CAPABILITY-EVIDENCE.md), and [decision register](./DECISION-AND-DEPENDENCY-REGISTER.md).

### Public-source facts previously recorded

The public Zomato materials reviewed on 2026-10-16 describe eligibility criteria and an onboarding flow that may include forms/NDA, a mock or sandbox, menu/order/outlet testing, authorized end-to-end testing, a feature demo, a controlled two-restaurant pilot, monitoring and gradual rollout. The public prerequisites state Zomato makes the final eligibility decision. These materials describe process and requirements; they do not show that this project has an assigned POC, eligibility decision, partner access, or approval. See the [Contract Inventory](./CONTRACT-INVENTORY.md) and [Partner Readiness](./PARTNER-READINESS.md).

## Current partner-access and Phase A blockers

The Prompt 074 evidence review found no project evidence of:

- Assigned authorized Zomato partner contact or written eligibility/onboarding decision.
- Issued POS/vendor/store identifiers.
- Executed NDA, other legal authorization, or approved secure document exchange.
- Authorized versioned endpoint contract, authentication/security specification, or credentials.
- Sandbox/mock endpoint, test-store access, fixtures, webhook registration or approved allowlisting.
- Internal Product, Engineering, Security, Legal/Privacy, Finance, or Operations approval.

The detailed official endpoint reference was previously recorded as organization-login gated with HTTP 401. No restricted endpoint has been accessed for this approval pack. Exact schemas, authentication/signature rules, callback acknowledgements/retries, identifiers, lifecycle semantics, financial rules, limits, sandbox and acceptance criteria remain `NOT_PROVIDED` or `PARTNER_CONFIRMATION_REQUIRED`.

Therefore **Phase A remains `PHASE_A_BLOCKED`**. Approval of this brief would only permit the next internal onboarding step—not implementation review, coding, or production activation.

## Why contract access must precede adapter implementation

Public operation names and internal platform models do not specify a working partner contract. Guessing can:

- Misroute an order or menu update because provider/store/item identity and mapping cardinality are unknown.
- Lose, duplicate or incorrectly acknowledge order events due to unknown identifiers, signature rules, deadlines, redelivery and idempotency behavior.
- Trigger incorrect Order state, refund, inventory, kitchen or merchant actions because partner lifecycle transitions and cancellation/return/MAC semantics are not documented.
- Create customer-billing, tax or settlement errors because price/variant, packaging/delivery charge, tax, rounding, PC guardrail and mismatch ownership are unresolved.
- Expose customer/rider information or credentials if data scope, masking, access, retention and secret-handling rules are guessed.
- Fail certification or production reliability expectations if throttling, timeouts, uptime measurement, support response and rollout controls are unknown.

Current mapping safeguards are intentionally restrictive. This package does not request weakening them.

## Required decisions and accountable reviews

| Decision area | What must be decided / approved | Evidence before implementation review | Status |
|---|---|---|---|
| Business | Whether to pursue onboarding; eligibility evidence, target customer/value, commercial rationale, cost ownership and success measures. | Named sponsor, written discovery authorization, business case assumptions and approved limits on external representations. | `NOT_PROVIDED` |
| Product | Critical-feature baseline, launch vs post-integration scope, staff workflows, lifecycle, alerts, exceptions and acceptance measures. | Approved product scope and partner-confirmed behavior mapped to acceptance criteria. | `NOT_PROVIDED` |
| Engineering | Contract interpretation, identity crosswalk, runtime behavior, failure/reconciliation strategy, API/UI/data impact and maintainability. | Authorized versioned schemas, technical design review and test plan; no implementation before approval. | `NOT_PROVIDED` |
| Security | Auth/signatures, credential lifecycle, inbound/outbound threat model, network allowlisting, audit and incident handling. | Partner security contract and internal security sign-off; secrets handled only through approved systems. | `NOT_PROVIDED` |
| Legal / Privacy | NDA/terms applicability, data processing, permitted use, customer/rider contact data, retention/deletion, incident obligations and document handling. | Legal/privacy review and approvals in authorized records; no repository copy of secrets or restricted content unless approved. | `NOT_PROVIDED` |
| Finance / Reconciliation | Price authority, currency/precision, taxes including GST 9(5), PC/DC, discounts, rounding, refunds and reconciliation. | Partner examples and finance-approved mapping, mismatch and settlement rules. | `NOT_PROVIDED` |
| Operations / SRE | 24x7 ownership, under-10-minute response interpretation, staffing, availability measurement, monitoring, escalation and pilot rollback. | Capacity decision, named PICs, measured/approved SLO definitions, runbook and support model. | `NOT_PROVIDED` |
| Zomato | Eligibility, POC, POS ID, governing contract/version, test access, certification and rollout decision. | Written authorized partner artifacts and sign-offs. | `NOT_PROVIDED` |

Use the [owner and approval matrix](./ONBOARDING-OWNER-AND-APPROVAL-MATRIX.md) to assign accountable people and record evidence.

## Work categories and dependencies — no effort or dates estimated

This is a category map, not a delivery estimate or commitment:

1. **Internal authorization and ownership:** designate sponsor/business owner; authorize official discovery; define communications and disclosure boundaries.
2. **Partner onboarding and contract discovery:** obtain POC, eligibility decision, POS/store identity, applicable NDA/secure exchange, versioned schemas, auth/security and operational contract, and sandbox/test-store access.
3. **Cross-functional review:** security/legal/privacy, product, engineering, finance and operations review; resolve data, lifecycle, money, support and reliability decisions.
4. **Provider-neutral safety and operations work:** if approved after evidence, assess durable command/status projection, identity crosswalk, audit, reconciliation, alerting and support visibility. Scope depends on partner contract and internal approvals.
5. **Provider-specific menu/outlet work:** depends on approved schemas, external identities, catalog/charge/tax decisions, feature baseline and test fixtures.
6. **Provider-specific order/lifecycle work:** depends on verified auth, webhook and idempotency rules, external item mapping, approved Order/Kitchen/cancellation/refund policy and operational ownership.
7. **Certification and rollout:** depends on completed implementation review and separate coding authorization, partner test access, feature acceptance, security release review, pilot approval and measured operational readiness.

No person-days, calendar dates, delivery sequence beyond dependencies, staffing capacity, or launch date has been estimated because inputs and owner assignments are absent.

## Key risks and proposed controls

| Risk | Evidence / uncertainty | Proposed control before proceeding |
|---|---|---|
| Unsupported lifecycle assumptions | Public pages name operations; complete states, deadlines, rejection/cancellation/return/MAC rules are not provided. | Obtain partner transition/action matrix; have Product and Operations approve; preserve internal state guards and explicit staff authorization. |
| Financial reconciliation | Internal Orders calculates totals, while partner authority and PC/DC/tax/GST 9(5), rounding and refunds are unresolved. | Obtain partner examples and Finance-approved source-of-truth/mismatch policy before financial mapping. |
| Data protection and credentials | Customer/rider fields and call masking are mentioned publicly; data schema, purposes, retention and auth details are unavailable. | Require Legal/Privacy/Security review, least privilege, approved secret delivery, data minimization and retention controls. Never place credentials in docs. |
| Reliability and partner obligations | Public prerequisites describe high uptime and rapid 24x7 response; local staffing and measured SLO evidence are not documented. | Operations/SRE to confirm capacity, definitions, monitoring, escalation, runbook and reporting before any production commitment. |
| Production support | No named PICs, rota, support channel, escalation coverage or rollout approval are evidenced. | Assign accountable Ops/SRE and business owners; define pilot ownership, rollback and incident responsibilities before certification/pilot. |
| Identity and tenant isolation | Provider identifiers and cardinality are unknown; current mapping derives scope from saved internal mapping. | Obtain explicit crosswalk contract; retain mapping-derived scope and test tenant/outlet isolation. |
| Eligibility and business value | Public minimums and final decision are not independently verified for this business; customer demand/value is unmeasured. | Verify internal volume/business case and obtain written Zomato eligibility decision before implementation planning. |

These controls are proposals for review, not approvals or commitments.

## Explicit exclusions

Approval of this brief does **not**:

- Commit to a Zomato integration, delivery date, service level, feature parity, or production launch.
- Claim Zomato eligibility, partner acceptance, certification, or commercial agreement.
- Authorize accepting NDA/legal terms, sending external communications/forms, or sharing information; those require designated authority and applicable review.
- Authorize adapter implementation, migrations, application changes, credential configuration, mapping enablement, or live partner traffic.
- Authorize production integration activation or rollout.

## Approval record

| Requested approval | Approver | Decision / evidence | Status |
|---|---|---|---|
| Permit official onboarding discussions for discovery only | `OWNER_UNASSIGNED` (Executive/business sponsor) | No approval recorded. | `NOT_PROVIDED` |
| Designate accountable business onboarding owner | `OWNER_UNASSIGNED` (Executive/business sponsor) | No owner assignment recorded. | `NOT_PROVIDED` |
| Approve controlled disclosure boundaries and route for external contact | `OWNER_UNASSIGNED` (Business/Legal/Security) | No approval recorded. | `NOT_PROVIDED` |

Document approval separately from future legal, implementation, pilot, and production approvals. A completed brief is not itself an approval.
