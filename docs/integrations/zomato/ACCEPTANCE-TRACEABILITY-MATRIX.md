# Zomato Acceptance Traceability Matrix

**Status:** Internal disposable PostgreSQL runtime acceptance verified; partner acceptance remains blocked
**Evidence date:** 2026-10-19 (Prompt 089 reconciliation)

This matrix maps the [official public critical list](https://www.zomato.com/developer/integration/docs/getting-started/critical-feature-list/) to current repository evidence and future proof. Public names do not disclose detailed endpoint contract or test assertions. Every feature requires partner confirmation and eventual partner sign-off; internal tests alone cannot establish parity.

Evidence codes:

- `R` — current repository source evidence summarized in [repository capability evidence](./REPOSITORY-CAPABILITY-EVIDENCE.md).
- `N` — no equivalent provider workflow verified in inspected sources.
- `C` — exact partner contract/acceptance required.
- “Runtime/browser evidence” below is a required future artifact, not a claim that it exists.

## Current technical evidence — Prompt 088

Prompt 088 reports `RUNTIME_ACCEPTANCE_PASS`: all 12 tests in the guarded disposable PostgreSQL runtime suite passed with zero failures and zero skips; all 36 migrations applied in that disposable run; migration 036 direct down, preservation, and reapply passed. The suite includes scenarios A-G for persisted claims, concurrent claims, stale-claim fencing, retry exhaustion, duplicate/changed-payload deliveries, canonical Orders idempotency, and post-commit recovery, plus mapping/credential/outlet validation, fail-closed no-adapter behavior, callback verification, and retry/visibility checks. Focused units, full database-free backend regression, server build, type-check, and whitespace checks also passed per the [Prompt 088 final report](../../implementation-reports/PROMPT-088-RUNTIME-HARNESS-CORRECTIONS-FINAL.md).

This evidence verifies the internal guarded runtime only. It is not a Zomato/Swiggy adapter test, authorized partner sandbox test, partner feature sign-off, production certification, or approval to change provider flags or activate mappings. Partner-specific acceptance evidence in the matrix remains future work.

| Official feature | Existing component / evidence | Planned task | Required tests | Runtime / browser evidence required | Partner sign-off |
|---|---|---|---|---|---|
| Adding New Item | R: Catalog item domain; N: no partner publishing | Phase C menu create and identity mapping | Schema validation, create/update/retry, duplicate/version conflict | Menu publish and visible item in authorized test store | Required |
| Adding Category/Sub Category | R: internal categories; N: provider map | Phase C hierarchy mapping | Parent/order/delete edge cases | Published category tree | Required |
| Veg/Non-veg Tags | N/C | Phase C tag mapping | Allowed values, round-trip/readback | Test menu item tag evidence | Required |
| Price | R: internal pricing; C: partner currency/precision/authority | Phase A finance rules, Phase C publication | Exact decimals, variant price, mismatch | Published/read-back prices and reconciliation | Required |
| Managing Charges (pc, dc, and taxes) | R: internal charges/tax; C: partner rules | Phase A financial contract, Phase C operations | Tax/charge/rounding/cap/mismatch cases | Test order totals match approved expected values | Required |
| Add Variants | R: internal modifiers; C: provider schema | Phase C variant crosswalk/publication | Required/optional variant, invalid identity | Partner menu readback and sample order | Required |
| Add Addons | R: internal modifiers; C: provider structure | Phase C add-on mapping | Add-on composition/pricing/errors | Published add-ons and order round-trip | Required |
| Item Description | R: internal catalog text; N: partner sync | Phase C update flow | Length/encoding/moderation | Test store display/readback | Required |
| Category Day Schedule | N/C | Phase A timezone and schedule decisions, Phase C implementation | Day boundary, timezone, holiday | Schedule applied and observable in test store | Required |
| Category Time Schedule | N/C | Phase C schedules | Open/close boundary and DST if applicable | Authorized schedule behavior evidence | Required |
| Category OOS | R: internal availability only; N: category sync | Phase C category stock | Scope, expiry, restore, concurrent updates | Category unavailable/available test evidence | Required |
| Delete Category & SC | R: internal catalog only; C: provider deletion semantics | Phase C deletion | Referenced items, idempotency, failure | Partner category removal/readback | Required |
| GST 9(5) (India) | N/C: internal tax primitives do not prove bifurcation | Phase A finance/compliance, Phase C representation | Tax classification and calculation fixtures | Approved sample order/tax evidence | Required |
| Nutritional Information | N/C | Phase C item metadata | Units, optionality, validation, redaction | Published nutrition fields | Required |
| View Item Details | R: internal catalog; C: provider-required fields | Phase C details/readback | Contract field completeness | POS view compared with partner test fixture | Required |
| Variant Price Check | R: internal modifier prices; C: provider semantics | Phase C validation | Variant price assertions/mismatch handling | Test variant prices checked against partner view | Required |
| Variant OOS | R: internal availability; N: partner state | Phase C variant stock | Variant-only OOS and restoration | Variant unavailable while other variants remain available | Required |
| Meat Type Tag | N/C | Phase C metadata | Allowed-value and item type cases | Partner menu readback | Required |
| Add-ons Level Tagging | N/C | Phase C metadata | Tag inheritance/invalid values | Partner menu readback | Required |
| Images on add-ons | N/C | Phase C media workflow | Upload/type/size/error/retry | Image visible on authorized test menu | Required |
| Category Timings | N/C | Phase C variable weekly timings | Different days, timezone, boundary | Test schedule behavior by day | Required |
| Serving Info | N/C | Phase C item metadata | Units, localization, validation | Partner menu readback | Required |
| Analogue Paneer/Cheese Declaration | N/C | Phase C declaration UX/data | Required/conditional declarations and audit | Approved test declaration visible | Required |
| Description Tags | N/C | Phase C mandatory prepending/tag flow | Correct prepend, no duplicate, localization | Resulting description inspected in test store | Required |
| Order Notification - Alert/Popup | R: order UI/event ledger; N: provider real-time alert | Phase D notification and acknowledgement | Duplicate, missed alert, offline/reconnect, escalation | Browser alert and acknowledgement timing in sandbox | Required |
| Order Rejection | R: internal cancel only; C: provider reject | Phase D staff reject action | Capability, deadline, duplicate command | Sandbox reject and resulting status | Required |
| Rejection Reason at par with Z | N/C | Phase A reason catalog, Phase D mapping | Every approved reason and invalid value | Rejection reason accepted and displayed | Required |
| Rejection Message with IOOS marked | R: internal availability; N: provider item reference | Phase C crosswalk + Phase D reject payload | Item identity, missing/ambiguous mapping | IOOS rejection and item association in sandbox | Required |
| Kitchen Preparation Time | R: Kitchen/KOT; N: partner KPT flow | Phase D KPT UX/calculation | Units, initial/update timing, bounds | KPT displayed and partner value confirmed | Required |
| Mark Order Ready | R: internal ready state; N: partner outbound status | Phase D status command | Transition, authorization, timeout/retry | Ready update reflected by partner | Required |
| View Order Summary | R: internal Order detail; C: partner field set | Phase D summary and normalization | Required fields, instructions, totals, privacy | Browser detail compared with approved fixture | Required |
| Order Return Flow | N/C | Phase D cancellation return | Deadline, duplicate, late/conflict | Return request/result and operator recovery | Required |
| Mark Item OOS | R: Catalog availability; N: partner update | Phase C stock operation | Item crosswalk, retry, restore, scope | OOS state reflected by partner | Required |
| No Cutlery / Cooking Instruction | R: KOT instructions; N: aggregator note mapping | Phase A data policy, Phase D normalization/display | Bounds, sanitation, no silent drop, display | Instruction visible to authorized kitchen staff | Required |
| Merchant Agreed Cancellation | N/C | Phase D MAC workflow | Agreement/rejection, deadlines, duplicate and late responses | Complete sandbox MAC round trip/audit | Required |
| Call Masking on Demand | N/C | Phase A privacy/auth decision, Phase D capability | Authorization, unavailable/expired number, audit | Test masked-call action without real customer data | Required |
| Bulk Order Support | N/C | Phase A thresholds/dispatch ownership, Phase D flow | Threshold, capacity, partner delivery request errors | Bulk scenario demonstrated in sandbox | Required |
| Fetch Order Status | N/C | Phase D status query/projection | stale/missing/out-of-order status | Reconciliation run and corrected projection | Required |
| Post Acceptance Cancellation | R: internal cancel; C: partner/refund semantics | Phase A lifecycle/finance, Phase D flow | State side effects, refund/inventory, race conditions | Sandbox cancellation and reconciled outcome | Required |
| Store Operational Hours | R: internal settings only; N: provider sync | Phase C outlet schedule | timezone, exception/holiday, boundary | Hours update visible in test store | Required |
| Turn Outlet on/off | N/C | Phase C outlet-state control | capability, retries, conflicting updates | State change and staff-visible result | Required |
| Offline Reason API | N/C | Phase C reason mapping | allowed reasons and invalid values | Outlet offline reason accepted/read back | Required |
| Zomato Help Centre (Live Support Chat) | N/C | Phase C approved support link | auth/session, unavailable link, safe navigation | Browser link opens the approved support surface | Required |
| PC Guardrails (within 6 months) | R: internal charge logic; C: caps | Phase A deadline/formula, Phase C enforcement | Item/cart cap boundaries and rounding | Partner validation of guarded charge | Required |
| Menu Moderation (within 6 months) | N/C | Phase C moderation callback/notification | hold/release, retry, notification authorization | Moderation event and operator response demo | Required |
| Item Addition Panel (within 6 months) | N/C | Phase C panel per approved UX | suggestion identity, duplicate, user selection | Feature demo in approved test environment | Required |

## Cross-cutting acceptance gates

Before any feature is considered complete:

1. Contract fixture and schema version are approved; unknown required semantics fail explicitly.
2. Authentication, secret handling, tenant/outlet scope, capabilities, audit and privacy controls pass targeted tests.
3. Unit tests cover validation and edge cases; repository/runtime tests cover persistence, concurrency, retries and recovery.
4. API/OpenAPI tests cover the implemented interface; browser tests cover staff-facing happy and failure paths.
5. Authorized mock/sandbox E2E proves the partner round trip using non-production fixtures.
6. Zomato accepts the feature/demo evidence against the agreed baseline.
7. No unresolved severity level that blocks partner certification; feature flags and rollback are available for rollout.

Prompt 073 executed none of these tests. Required runtime/browser evidence is future work.
