# Zomato Repository Capability Evidence

**Assessment date:** 2026-10-19 (Prompt 089 reconciliation)
**Purpose:** Evidence register for the [implementation roadmap](./CRITICAL-FEATURE-IMPLEMENTATION-ROADMAP.md). This records repository behavior, not Zomato parity or partner acceptance.

## Evidence labels

- `REPOSITORY_VERIFIED` — directly supported by current source/test inspection.
- `REPORT_ONLY_NOT_REVALIDATED` — reported in prior Prompt 070–072 documents but not treated as fresh runtime/test proof here.
- `INFERRED` — bounded design implication from verified repository behavior; not a partner fact.
- `NOT_FOUND` — no equivalent implementation found in the inspected relevant surfaces; not proof that no code exists anywhere.
- `PARTNER_CONTRACT_REQUIRED` — provider semantics or acceptance criteria are gated/unavailable; implementation cannot safely infer them.

For the current implementation inventory below, use these capability states: `VERIFIED_IMPLEMENTED`, `PARTIALLY_IMPLEMENTED`, `NOT_IMPLEMENTED`, `BLOCKED_ON_PARTNER_CONTRACT`, `BLOCKED_ON_APPROVAL`, and `NOT_VERIFIED`. These states describe the repository boundary and evidence available on this date; they do not assert partner parity.

## Current capability inventory — Prompt 089

| Capability | Current state | Source/test evidence and boundary |
|---|---|---|
| Provider-neutral adapter contract and flags | `PARTIALLY_IMPLEMENTED` | `aggregators.ts` defines the adapter contract, but ZOMATO and SWIGGY remain `CONTRACT_PENDING` with all four capabilities false; no provider-specific adapter was found under reviewed `server/src`. |
| Mapping creation and disabled state | `VERIFIED_IMPLEMENTED` | Routes validate restaurant/workspace/outlet ownership, create mappings disabled, set `credentialReference: null`, and expose only a configured boolean. |
| Mapping activation | `PARTIALLY_IMPLEMENTED` | `mappingUpdate` rejects unknown/credential-reference input and the route rejects `enabled=true` with 409. This is a verified safety restriction, not an activation feature. |
| Credential-reference validation and resolution | `PARTIALLY_IMPLEMENTED` | Exposed route rejects credential-reference input and does not reveal values; no credential resolver or usable provider credential flow is present. The capability remains unavailable. |
| Raw-body webhook boundary and provider verification | `PARTIALLY_IMPLEMENTED` | `app.ts` captures exact request bytes; routes require raw bytes and cap body size; webhook service invokes the injected provider verifier before normalization. No Zomato verifier, signing contract, replay/key lifecycle, or partner fixtures are implemented. |
| Event identity, persistence, duplicates, and changed-payload conflicts | `VERIFIED_IMPLEMENTED` | Migration 034 uniqueness and webhook raw-body digest conflict behavior were exercised by Prompt 088 scenario G in disposable PostgreSQL. This is internal event behavior; partner event-ID stability and retry-byte semantics remain unconfirmed. |
| Claim fencing, stale reclaim, retry, and recovery | `VERIFIED_IMPLEMENTED` | Migrations 034/036, claim UUID predicates, bounded attempts, and retry worker are in source. Prompt 088 passed all 12 guarded PostgreSQL runtime tests, including competing claims, stale old-worker fencing, recovery, retry exhaustion, and recovery after Order commit. |
| Canonical Order ingress/idempotency | `VERIFIED_IMPLEMENTED` | Aggregator ingress derives tenant/outlet scope from the persisted mapping and calls canonical Orders creation with stable mapping/event idempotency. Imported Order creation remains distinct from placement/confirmation; Prompt 088 scenario G passed. |
| Order acknowledgements, rejection/return, status projection, and partner lifecycle | `BLOCKED_ON_PARTNER_CONTRACT` | No partner contract, reason taxonomy, status projection, or outbound partner command flow. Internal Order transitions are not a provider lifecycle mapping. |
| Menu/catalog synchronization and external item crosswalks | `NOT_IMPLEMENTED` | Internal Catalog items/modifiers/pricing exist; no aggregator external item/category/variant/add-on crosswalk or provider synchronization workflow was verified. Contract semantics and identities are also unavailable. |
| Outlet hours, schedules, and availability synchronization | `NOT_IMPLEMENTED` | Internal item availability/settings exist, but no partner schedule, outlet-state, serviceability, or sync/conflict workflow was found. |
| Partner financial reconciliation | `BLOCKED_ON_PARTNER_CONTRACT` | Internal totals and tax/charge primitives exist. Partner charge/tax/GST 9(5), rounding, refunds, settlements, and source-of-truth rules are absent; Finance approval is also outstanding. |
| Monitoring, on-call ownership, and support escalation | `BLOCKED_ON_APPROVAL` | Generic logging/metrics and a bounded retry worker exist, but no attributable aggregator on-call owner, approved SLO, partner escalation channel, staffed rota, or reviewed partner-specific runbook is evidenced. |
| Eligibility, sandbox, certification, pilot, and production readiness | `BLOCKED_ON_APPROVAL` | No project-specific eligibility decision, partner access/test store, certification, pilot, or rollout approval is evidenced. Public process descriptions are not project access or acceptance. |

Prompt 088 technical acceptance verifies only the guarded disposable PostgreSQL runtime and the implementation seams exercised by its tests. It does not certify the provider adapter, partner contract, deployed configuration, credentials, partner eligibility, or organizational readiness.

The official [Critical Feature List](https://www.zomato.com/developer/integration/docs/getting-started/critical-feature-list/) was publicly accessible on 2026-10-16. Its endpoint reference requires organization login and displayed “Please login with your organization email ID first” (401). The public feature names are evidence of requirements, not full schemas.

## Verified platform seams

| Concern | Evidence status | Current behavior and source |
|---|---|---|
| Aggregator contract | `REPOSITORY_VERIFIED` | [aggregators.ts](../../../server/src/modules/integration/domain/aggregators.ts) defines provider-neutral adapter/capability contracts. Zomato remains contract-pending and runtime capability flags are false. Its normalized order accepts internal catalog item/modifier identities and bounded quantities, not arbitrary partner financial or tenant fields. |
| Webhook boundary | `REPOSITORY_VERIFIED` | [aggregator-webhooks.ts](../../../server/src/modules/integration/application/aggregator-webhooks.ts) resolves persisted mapping scope, verifies raw bytes at the adapter boundary, records digest/event identity and handles durable ingress/deduplication. No Zomato verifier/schema is available. |
| Mapping persistence and activation | `REPOSITORY_VERIFIED` | [migration 034](../../../server/src/modules/integration/infrastructure/migrations/034-create-aggregator-foundation.ts) defines mapping/event persistence and unique mapping/event identity. [integration routes](../../../server/src/modules/integration/presentation/routes.ts) are capability protected; new mappings are disabled, credentials are rejected, and enablement remains blocked pending a verified adapter and resolver. |
| Retry | `REPOSITORY_VERIFIED` | [aggregator-retry-worker.ts](../../../server/src/modules/integration/application/aggregator-retry-worker.ts) is bounded, sequential and opt-in. It does not establish Zomato retry/ack rules. |
| Operator surface | `REPOSITORY_VERIFIED` | [aggregator-operations.component.html](../../../client/src/app/features/integrations/aggregator-operations.component.html) displays mapping/event metadata and eligible retries; it does not activate mappings or display credential values. |
| Orders validation/lifecycle | `REPOSITORY_VERIFIED` | [Orders use cases](../../../server/src/modules/orders/application/use-cases.ts) validate internal catalog values/totals during placement. [Order entities](../../../server/src/modules/orders/domain/entities.ts) and [services](../../../server/src/modules/orders/application/services.ts) enforce the internal status graph. Imported order intake does not equal placement or acceptance. |
| Kitchen/KOT | `REPOSITORY_VERIFIED` | [Kitchen use cases](../../../server/src/modules/kitchen/application/use-cases.ts) require eligible non-DRAFT Orders and matching active kitchen/station; KOT creation is separate and idempotent. No automatic Orders-to-Kitchen event consumer was verified. |
| Catalog concepts | `REPOSITORY_VERIFIED` | [Catalog entities](../../../server/src/modules/catalog/domain/entities.ts) define internal items, modifiers, prices/taxes and availability including AVAILABLE/UNAVAILABLE/OUT_OF_STOCK. No Zomato external identity crosswalk or partner sync was verified. |
| OpenAPI | `REPOSITORY_VERIFIED` | [integration OpenAPI](../../../server/src/infrastructure/openapi/integration.openapi.ts) describes provider-neutral contracts, not a Zomato API schema. |
| Existing test coverage | `REPOSITORY_VERIFIED` (file existence only) | Tests exist for [webhooks](../../../server/tests/unit/aggregator-webhooks.test.ts), [retry worker](../../../server/tests/unit/aggregator-retry-worker.test.ts), [Orders](../../../server/tests/unit/orders.use-cases.test.ts), [Kitchen](../../../server/tests/unit/kitchen.use-cases.test.ts), [Catalog availability](../../../server/tests/unit/catalog.pos-availability.test.ts), OpenAPI surfaces and [aggregator PostgreSQL runtime](../../../server/tests/integration/aggregator.postgres.runtime.test.ts). No Prompt 073 tests were run; existence is not a passing result or partner proof. |

Historical Prompt 071-R browser/PostgreSQL acceptance and Prompt 070–072 test results are `REPORT_ONLY_NOT_REVALIDATED` for this planning task. They must not be represented as current Zomato partner certification.

## Published feature evidence and gap classification

Classifications describe current verified Zomato-equivalent behavior: `PARTIAL` means an internal concept exists but provider behavior is missing/unproven; `MISSING` means no equivalent provider workflow was verified; `PARTNER_CONTRACT_REQUIRED` means exact behavior remains unknown even where internal components exist. No row is established as Zomato-complete.

| Official public feature | Current repository evidence | Assessment / future work |
|---|---|---|
| Adding New Item | Internal catalog items exist; no partner sync/crosswalk. | `PARTIAL` — Phase C |
| Adding Category/Sub Category | Internal catalog hierarchy exists; no provider category mapping/sync. | `PARTIAL` — Phase C |
| Veg/Non-veg Tags | No partner dietary tag mapping verified. | `NOT_FOUND` — Phase C |
| Price | Internal pricing and placement validation exist; partner price update and variant price semantics do not. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Managing Charges (pc, dc, and taxes) | Internal charge/tax concepts exist; partner sync/reconciliation does not. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Add Variants | Internal modifiers exist; Zomato variant identity/sync not verified. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Add Addons | Internal modifier concepts exist; provider add-on mapping and publication not verified. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Item Description | Internal catalog descriptions; no partner update pipeline verified. | `PARTIAL` — Phase C |
| Category Day Schedule | No partner schedule implementation verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Category Time Schedule | No partner category schedule implementation verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Category OOS | Internal item availability exists, not category/subcategory provider propagation. | `PARTIAL` — Phase C |
| Delete Category & SC | Internal catalog deletion behavior is not provider deletion/parity. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| GST 9(5) (India) | Internal tax primitives do not prove required item-level goods/services bifurcation. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Nutritional Information | No partner item-level nutrition publication verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| View Item Details | Internal catalog detail exists; partner-required field set/order context unknown. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Variant Price Check | Internal modifiers/pricing exist; partner variant price check is not established. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Variant OOS | Internal availability exists, but partner variant-level state/crosswalk does not. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Meat Type Tag | No provider meat-type tagging verified. | `NOT_FOUND` — Phase C |
| Add-ons Level Tagging | No provider add-on dietary tags verified. | `NOT_FOUND` — Phase C |
| Images on add-ons | No partner add-on image workflow verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Category Timings | No verified per-day category timing configuration/sync. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Serving Info | No partner serving information field/sync verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Analogue Paneer/Cheese Declaration | No equivalent declaration workflow verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Description Tags | No mandatory provider description-tagging workflow verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Order Notification - Alert/Popup | Order UI and event ledger exist, but no verified real-time Zomato alert/ack. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Order Rejection | Internal cancellation is not provider rejection. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Rejection Reason at par with Z | No partner reason taxonomy/mapping. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Rejection Message with IOOS marked | Internal availability exists; no provider rejection payload/item crosswalk. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Kitchen Preparation Time | Kitchen/KOT exists; no provider KPT computation/display/update verified. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Mark Order Ready | Internal lifecycle has readiness; no provider outbound status client. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| View Order Summary | Internal Order details exist; partner order fields/charge parity unverified. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Order Return Flow | No provider cancellation return-to-merchant flow verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Mark Item OOS | Internal availability exists; no partner stock update endpoint/crosswalk. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C/D |
| No Cutlery / Cooking Instruction | KOT supports internal instructions; aggregator normalizer excludes notes and no provider mapping verified. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Merchant Agreed Cancellation | No MAC relay/response workflow verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Call Masking on Demand | No provider masked-contact generation workflow verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Bulk Order Support | No bulk-specific flow or request-another-delivery-partner behavior verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Fetch Order Status | No provider status-fetch callback/projection verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Post Acceptance Cancellation | Internal cancellation exists; provider post-acceptance, refund and reconciliation semantics do not. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/D |
| Store Operational Hours | Internal settings do not prove provider hours/timings sync. | `PARTIAL`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Turn Outlet on/off | No partner outlet-state control verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Offline Reason API | No provider offline-reason API/workflow verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Zomato Help Centre (Live Support Chat) | No partner Help Centre link/live support surface verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| PC Guardrails (within 6 months) | Internal charge calculations do not establish partner caps. | `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Menu Moderation (within 6 months) | No provider moderation state/notification workflow verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |
| Item Addition Panel (within 6 months) | No partner item-suggestion panel verified. | `NOT_FOUND`, `PARTNER_CONTRACT_REQUIRED` — Phase A/C |

## Limits of this evidence

- “Not found” is limited to inspected integration, Orders, Kitchen, Catalog, OpenAPI, UI and test surfaces; it does not assert absence from every file.
- Existing generic support for a concept (price, availability, descriptions, status) is not evidence of partner-compatible behavior.
- The current aggregator foundation intentionally blocks activation. This roadmap is not permission to relax those safeguards.
