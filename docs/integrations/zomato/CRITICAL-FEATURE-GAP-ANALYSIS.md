# Zomato Critical Feature Gap Analysis

**Assessment date:** 2026-10-16  
**Rule:** Zomato's public prerequisites state that POS vendors must achieve **100% feature parity** for its critical feature list. A similarly named screen/API is not proof of partner-compatible behavior. Full endpoint schemas and approval test criteria are behind organization-login-gated API references.

## Evidence reviewed

- Official [Critical Feature List](https://www.zomato.com/developer/integration/docs/getting-started/critical-feature-list/) (public page showed “Last updated on Oct 7, 2026”).
- Official [Prerequisites](https://www.zomato.com/developer/integration/docs/getting-started/prerequisites/) (“Critical Feature Parity”).
- Repository code for Catalog, Orders, Kitchen, restaurant settings, Integration aggregator contracts and UI.
- [Prompt 070 report](../../implementation-reports/PROMPT-070-AGGREGATOR-INTEGRATION-FOUNDATION-FINAL.md), [Prompt 071 report](../../implementation-reports/PROMPT-071-AGGREGATOR-FOUNDATION-CLOSURE-FINAL.md), and [Prompt 071-R report](../../implementation-reports/PROMPT-071-R-AGGREGATOR-ORDER-LIFECYCLE-BROWSER-CLOSURE-FINAL.md). Prior reports are context; repository source and tests remain evidence.

**Gap labels:** `PARTIAL` = related internal capability exists but end-to-end Zomato behavior is absent/unverified; `MISSING` = no equivalent workflow verified; `CONTRACT_UNKNOWN` = operation is publicly named, but required schema/semantics are inaccessible. No feature is marked complete for Zomato parity.

## Public critical features

| Official required feature | Actual platform implementation/evidence | Gap classification | Test evidence | Priority / future work |
|---|---|---|---|---|
| Add new menu item | Catalog supports internal menu item CRUD; no outbound Zomato menu sync, external ID mapping or processing result. | `PARTIAL` | Catalog unit/routes tests exist; no Zomato contract tests. | P0 after menu schema; provider menu publishing workstream. |
| Add category/subcategory | Internal catalog category tree exists; no partner category mapping/sync. | `PARTIAL` | Catalog tests only. | P0 after schema; include parent/ordering/translation rules. |
| Manage PC/DC/taxes (packaging charge, delivery charge, taxes) | Internal Orders computes prices/tax/service charge, but there is no approved partner charge/tax mapping or outbound update. | `PARTIAL` | Orders unit tests validate internal totals; no partner financial parity proof. | P0; finance/product decision and partner schema required. |
| Category day schedule | No Zomato schedule integration or demonstrated equivalent schedule control. | `MISSING` | No Zomato tests found. | P0 for public 100% parity; confirm timezone/holiday behavior. |
| Category time schedule | No Zomato category timing sync demonstrated. | `MISSING` | No Zomato tests found. | P0; partner contract and scheduler/UI mapping. |
| Category OOS (category/subcategory out of stock) | Catalog has availability concepts; category OOS synchronization and propagation to Zomato are absent. | `PARTIAL` | Catalog availability tests are internal only. | P0; clarify scope, expiry and restoration. |
| Category variable timings | No equivalent Zomato category time configuration/sync verified. | `MISSING` | No partner tests. | P0; contract and business timezone decision. |
| Order notification alert/popup/ringing | Orders UI exists; aggregator event operations UI displays ledger rows and manual retries, but no verified real-time Zomato new-order alert/ack flow. | `PARTIAL` | Browser accepted synthetic event admin/retry flow only. | P0; alert, sound, acknowledgement timeout, dedup and fallback requirements. |
| Order rejection | Internal cancellation exists, but no provider-specific reject action/outbound call. | `PARTIAL` | Orders tests cover internal lifecycle, not Zomato rejection. | P0; map authorized staff action and reason taxonomy. |
| Rejection reason parity with Zomato | No partner rejection code mapping. | `MISSING` | None. | P0; obtain official reason catalog and semantics. |
| IOOS rejection includes item ID | No aggregator rejection or external item identity crosswalk. | `MISSING` | None. | P0; requires catalog mapping, UI checklist and verified payload. |
| Kitchen Preparation Time | Kitchen/KOT work exists, but no demonstrated Zomato KPT calculation, representation or outbound update. | `PARTIAL` | Kitchen unit tests and lifecycle acceptance do not test partner KPT. | P0; agree source, units, recalculation and update timing. |
| Mark Order Ready | Internal Order/KOT lifecycle supports readiness, but no outbound Zomato API client. | `PARTIAL` | Kitchen/Orders internal tests only. | P0; map verified authorized state to provider update. |
| View Order Summary | Orders UI can display canonical internal details; it is not verified against Zomato-required fields, charges or instructions. | `PARTIAL` | Browser tests did not exercise partner order display. | P0; compare required summary fields with authorized order schema. |
| Order Return Flow for cancelled orders | No verified Zomato return-to-merchant order return flow. Internal cancel is not equivalent. | `MISSING` | No partner tests. | P0; clarify return event, ack deadline and operator UX. |
| Mark Item OOS | Catalog availability state exists, but Zomato stock update endpoint is not integrated. | `PARTIAL` | Catalog tests not contract-compatible evidence. | P0; stock endpoint and item/variant crosswalk required. |
| No cutlery / cooking instruction | Order items have notes and KOT supports special instructions, but aggregator normalization rejects notes and no Zomato rendering/field mapping exists. | `PARTIAL` | KOT tests are internal; no external instruction test. | P0; schema, validation, privacy, display and staff acknowledgment. |
| Merchant Agreed Cancellation (MAC) | No Zomato MAC relay/response flow. Internal cancellation is separate and can involve payment/inventory effects. | `MISSING` | No partner tests. | P0; approval state machine, deadlines and refund reconciliation. |
| Bulk order support / request another delivery partner | No verified order-size UX, bulk-specific logistics or delivery-partner reassignment flow. Quantity limit alone is not parity. | `MISSING` | None. | P0; define thresholds, route and partner operations. |
| Fetch Order Status | Public callback operation exists, but platform has no Zomato status-query callback/read model. | `MISSING` | None. | P0; specify staleness thresholds and projection. |
| Post-acceptance cancellation | Existing cancellation API is not a Zomato post-acceptance reject flow and does not define provider notification/reconciliation. | `PARTIAL` | Internal Orders tests only. | P0; resolve preparation/payment/refund and merchant-agreed semantics. |
| Store operational hours / delivery timings | Restaurant/outlet settings exist; partner hours/timing APIs and sync are not present. | `PARTIAL` | Settings tests not partner-compatible proof. | P0; schedule/calendar, exceptions/timezones and status ownership. |

## Features designated “within 6 months” on the public list

Public page has a separate section titled **“Features to be Developed Within 6 Months of Integration”**. The POC must confirm whether and how this timing applies to a new onboarding:

| Feature | Current evidence | Gap | Follow-up |
|---|---|---|---|
| PC guardrails: max packaging-charge cap at item/cart value | Internal financial calculations exist; no Zomato-specific caps/partner constraints verified. | `CONTRACT_UNKNOWN` | Obtain guardrail formula, enforcement side and launch vs post-launch deadline. |
| Menu moderation notification for on-hold items | Public menu management page names moderation callback; no integrated menu moderation state/UX. | `MISSING` | Obtain callback schema, hold/release workflow and required feature-demo coverage. |
| Item Addition Panel: suggestion of items | No Zomato suggestion panel or integrated equivalent verified. | `MISSING` | Clarify expected POS surface and whether mandated after launch only. |

## Other publicly documented but unclassified compatibility items

The Order Management page also lists delivery partner assignment and pickup/delivery updates, delivery partner status notifications, ratings, complaints, contact details (masked), and cancellation/MAC operations. The Menu and Outlet pages expose menu processing/moderation results, stock state, delivery charge, delivery status/serviceability, delivery timings/surge timings, logistics and self-delivery serviceability. The complete contract schemas were not accessible, so these remain contract discovery items rather than presumed launch-ready features. See [Contract Inventory](./CONTRACT-INVENTORY.md).

## Overall gap decision

The public prerequisite is 100% parity. Evidence proves only an internal Orders lifecycle and synthetic provider-neutral ingress, not parity across the listed Zomato menu/order/outlet operations. Several required workflows are `MISSING`; others are only partial internal capabilities. Therefore parity is **not met** and the platform is **not ready for adapter implementation or partner approval**. First obtain authorized contracts and product decisions, then create a sequenced, separately reviewed implementation plan. This document does not authorize implementing the missing features.
