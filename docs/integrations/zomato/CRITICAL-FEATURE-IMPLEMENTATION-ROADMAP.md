# Zomato Critical-Feature Implementation Roadmap

**Status:** Planning only — no feature implementation authorized
**Evidence date:** 2026-10-16
**Planning outcome:** `PLAN_COMPLETE_PLATFORM_GAPS_IDENTIFIED`

This dependency-aware roadmap translates the [published critical feature list](https://www.zomato.com/developer/integration/docs/getting-started/critical-feature-list/) into future work based on verified repository behavior. The public list is the scope baseline, not a provider contract. The detailed API reference requires organization-login access; no undocumented payload, authentication, callback, retry, status, or certification behavior is assumed. Work on a Zomato adapter, production registration, mapping activation, or live calls remains blocked until the relevant partner decisions and approval gates are satisfied.

See [repository capability evidence](./REPOSITORY-CAPABILITY-EVIDENCE.md), [decision and dependency register](./DECISION-AND-DEPENDENCY-REGISTER.md), and [acceptance traceability matrix](./ACCEPTANCE-TRACEABILITY-MATRIX.md).

## Phase A checkpoint — Prompt 074 (2026-10-16)

**Gate: `PHASE_A_BLOCKED`.** The repository review found no assigned partner POC, actual eligibility decision, issued POS ID, approved document exchange, sandbox/test store, credentials, webhook registration, allowlist record, or internal Product/Security/Finance/Legal/Operations approval. Public onboarding material is process evidence, not proof of access. No decision is closed.

The detailed endpoint reference remains organization-login gated per the existing documented HTTP 401 result. Current source safeguards were rechecked and remain fail-closed; no Zomato adapter or partner runtime configuration was introduced. See the [Phase A discovery result](./PHASE-A-PARTNER-DISCOVERY-RESULT.md) and [external questionnaire](./PARTNER-QUESTIONNAIRE-EXTERNAL.md). The [Contract Inventory](./CONTRACT-INVENTORY.md) was reviewed but not modified because no new official or authorized partner artifact was obtained.

Do not begin adapter implementation or enable mappings. Exit requires authorized partner access and versioned contracts, a written eligibility/feature baseline, identifiers and test access, plus documented internal security/privacy, product/operations and finance approvals as itemized in the [decision register](./DECISION-AND-DEPENDENCY-REGISTER.md).

## Planning principles

1. Keep the current canonical Orders lifecycle and tenant-scope controls intact. An external event must not directly place/confirm an Order, create kitchen work, or change financial totals.
2. Obtain and approve versioned partner schemas and commercial/product decisions before binding a provider adapter to provider-neutral interfaces.
3. Make partner-scoped identifiers explicit crosswalks. Do not infer tenant, outlet, menu-item, variant, or add-on identity from display values.
4. Keep high-risk order actions authorized, audited, idempotent where applicable, and visible to staff. Define a safe failure and reconciliation path for every partner command.
5. Distinguish the public list's separate “within 6 months” features from the list's other critical requirements. Confirm their actual launch deadline with the Zomato POC.
6. Do not claim parity, partner approval, SLA achievement, or acceptance from internal unit tests or synthetic browser flows.

## Dependency-ordered phases

### Phase A — Eligibility, contract, and product decisions

**Purpose / scope**

- Secure an authorized Zomato POC, organization access to the full versioned endpoint reference, applicable forms/NDA, mock/sandbox details, POS ID and test-store access.
- Confirm which critical-list version governs, what “100% parity” means for initial pilot, and whether the three separately listed six-month features are launch gates or post-integration obligations.
- Obtain complete schemas, auth/signature rules, identifier hierarchy, event ordering, acknowledgement deadlines, retries, rate limits, financial rules, business state transitions, menu behavior, outage expectations and test/certification criteria.
- Make internal product, operations, finance, privacy, security, and support decisions for action ownership, override behavior, data retention, support rota, monitoring, incident escalation, and availability evidence.

**Dependencies:** None. This phase is prerequisite to partner-specific implementation and to final approval of several reusable platform changes.

**Expected API / UI / data changes:** None. Maintain only approved contract documents, decision records and test fixtures in a later implementation task. No partner forms are submitted as part of this plan.

**Authorization and security:** Obtain business/legal approval for NDA and data exchange. Use approved secret exchange and access control. Do not place credentials or real customer information in source, tickets, fixtures or logs.

**Test gates / definition of done**

- Approved, versioned partner contract bundle and successful authorized access to mock/sandbox.
- Each public feature has an agreed testable interpretation, launch milestone, owner, behavior, error handling and acceptance evidence.
- Security approves inbound authentication, key rotation, outbound credentials/network policy, data minimization and incident process.
- Product/operations approve the internal-to-provider lifecycle and staff decision points; finance approves amount/tax/charge reconciliation rules.

**Excluded:** Coding guessed schemas; external requests; approving Zomato eligibility on its behalf; assuming the published prerequisites' thresholds mean the POS is eligible.

### Phase B — Provider-neutral platform safety and operational seams

**Purpose / scope**

- Define provider-neutral durable command/outbox and status-projection patterns only where required by Phase A contracts; preserve the existing raw-byte verification, mapping-derived scope, event deduplication and opt-in retry boundaries.
- Design explicit tenant/outlet-scoped external identity crosswalks for restaurants/outlets, categories/items, variants and add-ons, with uniqueness, lifecycle, audit, and safe unresolved/ambiguous handling.
- Define reconciliation and operator visibility for pending, failed, duplicate, stale, rejected and mismatched events/commands without exposing secrets.
- Provide explicit authorization and audit actions for order decisions, stock changes, menu/outlet operations, and any override.
- Add observability for delivery latency, acknowledgement, order fulfillment accuracy, retry age, partner availability and sanitized correlation IDs as contractually required.

**Dependencies:** Phase A. Do not extend the provider-neutral public API based on speculation.

**Expected API / UI / data changes:** Potential database crosswalk/outbox/projection migrations; scoped capability-protected APIs; operator UI for mapping, reconciliation and actionable failures. Exact schema/endpoints remain implementation decisions after contracts.

**Authorization and security:** Default-disabled activation; least-privilege capabilities; restaurant/outlet scope on every read and write; secrets handled only by an approved resolver; signed/raw body verification before processing; replay protection; audit trails; no silent fallbacks.

**Test gates / definition of done**

- Unit and repository tests cover tenant isolation, uniqueness, idempotency, concurrency, stale/out-of-order events, retries, secret redaction, authorization and safe terminal failures.
- Migration/runtime tests exercise persistence, transactions and restart recovery.
- API/OpenAPI and UI acceptance tests demonstrate scoped operator workflows and no credential disclosure.
- A threat review covers callbacks, outbound commands, identifier spoofing, replay, log leakage and operator override misuse.

**Excluded:** Enabling Zomato capability flags, allowing new mappings to activate, adding guessed fields, or changing current Orders/Kitchen state transitions.

### Phase C — Menu, catalog, and outlet parity

**Purpose / scope**

Implement contract-approved menu read/publish and moderation workflows, including categories/subcategories, item creation and deletion, descriptions, prices, variants, add-ons, dietary/meat/description tags, add-on images, serving and nutritional information, analogue cheese/paneer declaration, GST 9(5) item bifurcation, variable category schedules, and item/category/variant out-of-stock. Implement outlet operational hours, delivery timings, outlet on/off state, offline reasons, PC/DC/tax management and partner-defined guardrails. Include the Item Addition Panel and menu moderation notifications only according to the confirmed schedule.

**Dependencies:** Phases A and B; approved catalog crosswalk and financial/tax ownership rules.

**Expected API / UI / data changes:** Contract-bound menu/outlet adapter; catalog mapping and partner publication state; validation/error reporting; authorized menu and operational-hours interfaces; audit/history. Catalog changes must preserve internal POS behavior and distinguish local availability from partner publication status.

**Authorization and security:** Catalog/outlet capabilities and restaurant scope; validate media and text per approved contract; avoid sending unapproved personal data; audit every financial, availability and operational-status change.

**Test gates / definition of done**

- Contract fixtures cover full and partial menu updates, processing/moderation callbacks, version conflicts, retries, unknown IDs, schedule/timezone boundaries, availability restoration, image errors, tax/charge boundaries and outlet closures.
- Internal catalog, pricing, taxes and availability regression suites pass.
- Browser acceptance proves staff can see partner sync state and resolve failures; partner test environment confirms each supported feature.
- All published list features are demonstrated or explicitly blocked by a written partner exception; parity is not claimed from the UI alone.

**Excluded:** Guessing unsupported tax treatment, schedule timezone, list replacement semantics, or moderation lifecycle.

### Phase D — Order intake, staff decisions, and kitchen handoff

**Purpose / scope**

Implement authenticated order relay intake and staff-visible order notification (alert/popup/ringing); order detail summary; no-cutlery/cooking instructions; agreed Kitchen Preparation Time capture/display; rejection with partner-approved reason taxonomy and required item IDs for IOOS; merchant-agreed cancellation (MAC); cancellation return flow; bulk order support; post-acceptance cancellation; and provider status fetch/reconciliation. Preserve the current safe boundary: imported events remain non-placed until an authorized action, and KOT creation remains a separate authorized operation unless an approved, separately reviewed product design establishes otherwise.

**Dependencies:** Phases A and B, plus Phase C's external item/variant crosswalk and availability operations where rejection/IOOS depends on them.

**Expected API / UI / data changes:** Contract-bound inbound/outbound order adapter; durable provider event/command identities; explicit provider status projection; order summary changes if contract data necessitates; operator decision UI; alerts and escalation. Any Orders data-model change requires a separate migration and compatibility review.

**Authorization and security:** Verify callback authenticity before processing; derive tenant/outlet only from enabled persisted mapping; enforce action-level capabilities, idempotency, audit and reason validation; keep PII minimal and redacted; no direct status mutation outside transition validation.

**Test gates / definition of done**

- Unit and PostgreSQL runtime tests cover valid/invalid signature, duplicate/concurrent/out-of-order callbacks, deadlines, retries, stale status reconciliation, item crosswalk failures, financial mismatch, staff action authorization, repeated commands and recovery.
- Orders/Kitchen lifecycle tests demonstrate no bypass of placement/confirmation/KOT guards and correct inventory/payment side effects.
- Browser acceptance covers notification, order summary, rejection/IOOS, KPT, MAC, return, bulk and post-acceptance cancellation flows, including failures and operator recovery.
- Authorized mock/sandbox E2E and partner feature-demo sign-off for every order-list item.

**Excluded:** Auto-acceptance; direct KOT persistence from webhook; invented provider status mappings; automatic refund/compensation semantics absent approved contract.

### Phase E — Partner certification, controlled pilot, and production operations

**Purpose / scope**

Execute the approved mock-server tests, menu/order/outlet tests, authorized end-to-end testing, feature demo, controlled two-restaurant pilot, monitoring and gradual rollout described in public onboarding milestones. Prove operational prerequisites including the partner-confirmed scale threshold, 24x7 channel and under-10-minute response, and uptime greater than 99.999%, where applicable.

**Dependencies:** Phases A–D; Zomato eligibility decision; security/legal approvals; test/production credentials, allowlisting, callback registration and runbooks.

**Expected API / UI / data changes:** Only fixes approved from observed certification results; dashboards, alerts, incident and rollback procedures as needed. Production enablement is gated and reversible.

**Authorization and security:** Restricted production access, least privilege, credential rotation, incident response, partner-approved allowlisting and data-retention controls.

**Test gates / definition of done**

- All partner certification tests and feature demo signed off; no unresolved critical parity failure.
- Pilot monitored against agreed latency, fulfillment accuracy, availability and incident thresholds with documented rollback.
- Operational ownership and on-call contacts are staffed and verified; measured SLO evidence is reviewed over a partner-approved window.
- Zomato explicitly approves progression from pilot to gradual rollout.

**Excluded:** Treating internal tests, an operational dashboard or this roadmap as certification or production approval.

## Public critical-list coverage index

Every publicly listed feature is assigned to a future workstream. Detailed repository evidence and acceptance evidence are in the [capability evidence](./REPOSITORY-CAPABILITY-EVIDENCE.md) and [traceability matrix](./ACCEPTANCE-TRACEABILITY-MATRIX.md).

| Workstream | Published features |
|---|---|
| Menu / catalog | Adding New Item; Adding Category/Sub Category; Veg/Non-veg Tags; Price; Managing Charges (pc, dc, and taxes); Add Variants; Add Addons; Item Description; Category Day Schedule; Category Time Schedule; Category OOS; Delete Category & SC; GST 9(5) (India); Nutritional Information; View Item Details; Variant Price Check; Variant OOS; Meat Type Tag; Add-ons Level Tagging; Images on add-ons; Category Timings; Serving Info; Analogue Paneer/Cheese Declaration; Description Tags |
| Orders | Order Notification - Alert/Popup; Order Rejection; Rejection Reason at par with Z; Rejection Message with IOOS marked; Kitchen Preparation Time; Mark Order Ready; View Order Summary; Order Return Flow; Mark Item OOS; No Cutlery / Cooking Instruction; Merchant Agreed Cancellation; Call Masking on Demand; Bulk Order Support; Fetch Order Status; Post Acceptance Cancellation |
| Outlet / operations | Store Operational Hours; Turn Outlet on/off; Offline Reason API; Zomato Help Centre (Live Support Chat) |
| Publicly listed within six months | PC Guardrails; Menu Moderation; Item Addition Panel |

## Recommended next prompt

Obtain internal authorization to initiate official onboarding, assign a business owner and request an authorized Zomato POC and secure exchange process. Continue discovery only; do not implement adapter behavior until Phase A exit conditions are evidenced and the gate is explicitly re-evaluated.
