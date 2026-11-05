# Zomato-to-Platform Mapping Specification

**Status:** Design input only; not an adapter contract. Zomato order/menu API reference schemas require organization login and were unavailable during this review (2026-10-16). No field names or value sets are inferred from undocumented payloads.

## Existing platform invariants

Repository evidence:

- The provider-neutral event normalizer accepts only an internal `orderType`, `menuItemId`, quantity, optional display order and modifier IDs/quantities (`server/src/modules/integration/domain/aggregators.ts`). It does not accept external prices, taxes, discounts, payments, customer details, tenant IDs or outlet IDs.
- An enabled persisted mapping supplies organization/workspace/restaurant/outlet scope (`server/src/modules/integration/application/aggregator-webhooks.ts`, `server/src/modules/orders/presentation/controllers.ts`). Payload scope cannot select tenant context.
- The ingress creates an imported canonical Order through the existing Orders use case, with integration/provider/external-event system attribution and stable idempotency based on mapping + external event identity.
- Orders owns catalog validation, pricing, totals and lifecycle. `placeOrder` revalidates item, availability/pricing, modifiers and totals before `DRAFT -> PLACED`.
- The state graph is `DRAFT -> PLACED/CANCELLED`, `PLACED -> CONFIRMED/CANCELLED`, `CONFIRMED -> PREPARING/CANCELLED`, `PREPARING -> READY`, `READY -> COMPLETED`, `COMPLETED -> VOIDED`. Confirmation of a DRAFT is invalid.
- KOT creation is a separate authorized operation; it rejects DRAFT and requires eligible Order state plus matching active kitchen/station. There is no automatic Order-to-Kitchen consumer.
- External callback verification, complete provider schema and credentials are not configured. Mappings remain disabled until a verified adapter and credential resolver exist.

Therefore: external tenant/outlet identifiers are never authoritative; item identifiers require explicit catalog lookup; external financial totals are never copied over Orders-calculated totals; and partner statuses never bypass the internal state machine.

## Field mapping inventory

Classification meanings:

- `DIRECT_MAPPING`: semantics and target are known and can map without changing meaning.
- `TRANSFORMATION_REQUIRED`: known values need a defined conversion.
- `LOOKUP_REQUIRED`: map external identifier through an explicit scoped crosswalk/catalog lookup.
- `UNSUPPORTED`: current canonical ingestion intentionally does not accept the field.
- `PARTNER_SCHEMA_REQUIRED`: even the external field/value semantics are not available; do not implement until partner schema is obtained.

| Zomato concept | Evidence of concept | Current target/behavior | Classification | Required decision or control |
|---|---|---|---|---|
| External order identifier | Order relay concept is public; actual field name and stability are not. | External-event identity is stored on event and audit metadata; canonical Order idempotency is derived from event identity. | `PARTNER_SCHEMA_REQUIRED` | Obtain exact order ID/event ID distinction, uniqueness scope, lifetime and replay stability. |
| External event identifier/type | Public docs name relay/status webhook operations, not JSON fields. | `externalEventId`/`eventType` string validated and event unique constraint scoped to mapping. | `PARTNER_SCHEMA_REQUIRED` | Confirm exact ID/type fields, versioning, duplicate and reuse behavior. |
| External restaurant/store/POS ID | Public onboarding says POC issues POS ID and configures callbacks; full order schema gated. | Internal scope derives from persisted organization/workspace/restaurant/outlet mapping; account reference only is in current mapping API. | `LOOKUP_REQUIRED` | Obtain identifier hierarchy and explicit Zomato store/POS ID crosswalk. Never trust body ID for internal scope. |
| Outlet mapping | Mapping can contain a validated internal outlet ID belonging to selected restaurant. | Mapping-derived outlet scopes ingress; restaurant-wide mapping can have null outlet. | `LOOKUP_REQUIRED` | Confirm whether partner account/store maps one-to-one, one-to-many or restaurant-wide; require unambiguous mapping before activation. |
| External item ID/SKU | Public menu features establish items; field schema unavailable. | Current normalizer requires internal catalog UUID `menuItemId`; Orders requires active item/price at outlet. No external item crosswalk is present. | `LOOKUP_REQUIRED` | Add explicit, tenant/outlet-scoped mapping only after schema and item lifecycle confirmed; missing/ambiguous mappings must be terminal, not guessed. |
| Item name/description/category | Public feature list includes item/category creation; exact order snapshot fields unavailable. | Orders uses internal catalog snapshot; no untrusted external description is imported. | `PARTNER_SCHEMA_REQUIRED` | Decide whether partner-sent labels are informational only; internal catalog remains authoritative. |
| Variant/add-on/modifier ID | Variants/add-ons appear in product domain concepts but partner schema is gated. | Normalized order supports internal modifier UUIDs; no external modifier crosswalk. | `LOOKUP_REQUIRED` | Obtain variant/add-on structure, required/optional selections, quantities and pricing ownership. |
| Quantity | Order and menu concepts are public; schema field/range not accessible. | Integer quantity validated 1–100 by current normalizer and Orders validators. | `PARTNER_SCHEMA_REQUIRED` | Verify provider quantity semantics and agree handling outside internal bounds; never silently clamp. |
| Item notes/special instructions | Critical feature list explicitly names no cutlery/cooking instruction; exact payload unavailable. | Canonical order item supports notes and KOT supports special instructions, but normalized aggregator schema currently rejects notes. | `PARTNER_SCHEMA_REQUIRED` | Decide which instructions can be accepted, sanitation/length/PII rules and rendering; add no silent drop. |
| Missing-item checklist / IOOS tags | Critical list names rejection reason at parity with Z and item ID when rejected for IOOS. | No checklist/rejection-reason mapping in aggregator ingress; internal item availability is validated during staff placement. | `UNSUPPORTED` | Obtain exact reason and checklist schema, item identity, and required staff UX. |
| External order status | Public operations include confirm/reject/ready/picked-up/delivered and status callbacks, but no enum/schema. | Internal `OrderStatus` is closed enum and transition-validated. | `PARTNER_SCHEMA_REQUIRED` | Get all states, meanings, event sequencing and allowed transition matrix. Do not map unknown state to nearest internal status. |
| Currency | Schema unavailable. | Orders currency derives from restaurant/outlet/settings; provider values are not in normalized input. | `UNSUPPORTED` | Confirm partner currency expectations and mismatch policy; reject/hold if no approved reconciliation. |
| Item price, variant price, subtotal, total | Public critical list includes prices/charges; order relay schema is gated. | Current Orders application calculates unit price and totals from internal catalog; external totals are not accepted. | `UNSUPPORTED` | Obtain financial schema and agree comparison/reconciliation rule. Never overwrite internal calculation or auto-accept a mismatch. |
| Tax/packaging/delivery charges/discounts | Public feature list includes taxes, PC/DC; details unavailable. | Orders can store internal discounts/taxes/charges but aggregator normalized input does not accept external breakdown. | `UNSUPPORTED` | Partner/business must define authoritative source, included/excluded tax, caps, discount ownership, rounding, refunds and customer-facing mismatch handling. Do not silently discard a required amount. |
| Delivery/logistics metadata and rider assignment | Public API lists rider assignment/status and logistics status. Payload fields unavailable. | Order has order type; no Zomato rider/logistics projection in aggregator ingress. | `PARTNER_SCHEMA_REQUIRED` | Define a separate logistics model/projection and which changes do not mutate Order lifecycle. |
| Customer name/contact/address | Public contact-details operation says masked customer and delivery-partner contacts can be requested; relay schema unavailable. | Aggregator ingress intentionally accepts no customer details. | `UNSUPPORTED` | Require privacy basis, masking guarantees, role access, purpose and retention; do not store unmasked or masked data until approved. |
| Cancellation/rejection reason and MAC metadata | Public operation names; reason enums and payload schema are gated. | Internal cancel has optional reason; no MAC relay/action model or provider rejection outbound path. | `PARTNER_SCHEMA_REQUIRED` | Reconcile partner cancellation reason, actor, refundable payments and late/cancelled preparation policy with existing workflow. |
| External source attribution | Repository-defined contract, not provider JSON. | `source: IMPORT`; system actor records aggregator integration/provider/external event; event stores provider and event identity. | `DIRECT_MAPPING` (internal attribution only) | Keep server-derived; do not let callback select attribution or tenant context. |
| Event raw payload/financial data | Current security/data design. | Raw body is hashed, not persisted; only validated normalized order is retained while pending/retryable and excluded from event API response. | `UNSUPPORTED` | Do not retain raw payload or financial/PII copies without approved data minimization and retention design. |

## Financial reconciliation rule

**Proposed invariant (`REPOSITORY_VERIFIED`):** Orders is authoritative for internal menu availability, price, modifiers, taxes/discounts and totals. The aggregator normalizer must not supply partner totals to the canonical Order creation request. `placeOrder` recalculates and compares the draft snapshot to current catalog/settings and rejects stale snapshots.

**Unresolved (`PARTNER_CONFIRMATION_REQUIRED`):** public Zomato requirements include managing delivery/packaging charges and taxes, but the order schema, settlement semantics, “price inclusive/exclusive” rules, discounts, tax responsibility, rounding and customer receipt expectations are unavailable. If Zomato-relayed financial values differ from the internal computed order, the safe behavior must be agreed before adapter work (for example hold for staff reconciliation, rather than silently changing either amount). Do not mark the provider order accepted or confirm it automatically to hide a mismatch.

## Status and lifecycle reconciliation proposal

Public operation names are not a complete partner status enum. The following are actions named by public docs, not assertions that Zomato uses matching status strings. Only internal statuses shown are repository-defined.

| Documented external operation/concept | Potential internal state | Safe rule now | Staff action / unanswered contract |
|---|---|---|---|
| Order Relay Webhook / new order | `DRAFT` | Create only through current aggregator ingress as DRAFT; retain mapping/event attribution. | Staff reviews and invokes authorized placement. Need external status expected after relay and deadline. |
| Confirm Order | `CONFIRMED` only after internal placement | Do not call from webhook; `DRAFT -> CONFIRMED` is invalid. | Authorized staff placement then, if appropriate, separate authorized confirmation. Confirm whether partner expects confirm before/after preparation acceptance. |
| Reject Order | None until policy is defined; internal `CANCELLED` is not presumed equivalent | Do not map rejection reason or status directly. | Obtain pre/post-acceptance rules, external reason enum, IOOS handling and staff authorization requirements. |
| Mark Order as Ready | `READY` only if valid internal transition | Only existing lifecycle transition (`PREPARING -> READY`) may be used; no webhook-to-state mutation. | Staff/kitchen lifecycle action then partner update, if authorized and contract confirms. |
| Picked Up / rider status | No direct `OrderStatus` match | Treat as separate logistics status, not `COMPLETED`. | Define rider/logistics projection and how late pickup events are reconciled. |
| Delivered | Potentially related to `COMPLETED`, but not equivalent by assumption | Do not set `COMPLETED` from provider callback. Internal completion has inventory and financial behavior. | Agree business equivalence, authorized actor and downstream side effects. |
| Order timeout / rejection status webhook | No direct mapping | Record/audit as external observation only after event schema exists; never cancel/void automatically. | Define source-of-truth, timeout threshold, conflicting staff action and notification. |
| Merchant agreed cancellation relay/update | Potentially `CANCELLED` only through existing authorized cancellation flow | No direct transition or refund decision from callback. | Agree merchant approval, payment/refund disposition, preparation, and late/out-of-order behavior. |
| Unknown/duplicate/conflicting status | No transition | Deduplicate by verified event identity; unknown status is quarantined/reported; identical duplicate is idempotent; conflicting same ID is conflict. | Need stable status event identity/version and reconciliation SLA. |

No official external status enum or transition table was available. Do not derive one from endpoint names or map statuses by string similarity.
