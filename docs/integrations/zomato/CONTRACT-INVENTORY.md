# Zomato POS Contract Inventory

**Reviewed:** 2026-10-16  
**Contract completeness:** public documentation confirms operation families and some relative operation paths, but the detailed API reference is partner-login gated. Payload/response schemas and security semantics are therefore incomplete. Do not implement against operation names alone.

## Source register

Access date for every source below: **2026-10-16**. Labels use the evidence taxonomy in [Partner Readiness](./PARTNER-READINESS.md).

| ID | Official source and title | Sections reviewed | Finding |
|---|---|---|---|
| Z1 | [POS Integration Platform](https://www.zomato.com/developer/integration/) — Zomato Developer Platform | Public landing page | Public POS-integration entry point. |
| Z2 | [Overview](https://www.zomato.com/developer/integration/docs/overview/) — “Overview of POS Platform” | Menu, Order, Outlet Management; communication model | Official overview describes REST/JSON vendor-to-Zomato APIs and Zomato-configured webhooks to POS. |
| Z3 | [Prerequisites](https://www.zomato.com/developer/integration/docs/getting-started/prerequisites/) — “Integration Prerequisites” | Minimum volume, critical parity, on-call, uptime | Published thresholds and final Zomato eligibility decision; see [readiness matrix](./PARTNER-READINESS.md). |
| Z4 | [Milestones](https://www.zomato.com/developer/integration/docs/getting-started/milestones/) — “Milestones” | Initial setup through monitoring/scaling | Forms, mock, integration tests, E2E, feature demo, two-restaurant pilot, metrics and gradual rollout. |
| Z5 | [Pre-Integration Guide](https://www.zomato.com/developer/integration/docs/getting-started/development-for-integration/pre-integration/) | POS ID, webhook configuration, API keys, NDA, whitelisting | Generic onboarding steps are public; no exact auth scheme/header values are stated on the reviewed page. |
| Z6 | [Forms](https://www.zomato.com/developer/integration/docs/getting-started/forms/) | Vendor Onboarding Form | Form requests vendor/company details, webhook endpoints, header configuration, and environment-specific base URLs. Not submitted. |
| Z7 | [Critical Feature List](https://www.zomato.com/developer/integration/docs/getting-started/critical-feature-list/) | Menu, Order, Outlet features and six-month features | Current public page lists detailed critical capabilities; last-updated label was Oct 7, 2026. |
| Z8 | [Order management](https://www.zomato.com/developer/integration/docs/api-documentation/order-management/) | Live Order, Ratings, Complaints, Cancellation, Contact Details | Public descriptions and links identify operations; details route to gated API reference. |
| Z9 | [Menu management](https://www.zomato.com/developer/integration/docs/api-documentation/menu-management/) | Delivery Menu, Item Stock | Public descriptions and relative paths identify menu add/get, status callbacks and stock update. |
| Z10 | [Outlet management](https://www.zomato.com/developer/integration/docs/api-documentation/outlet-management/) | Delivery Charge, Delivery Status, Delivery Timings, Logistics Status | Public descriptions and relative paths identify outlet operations and a serviceability callback. |
| Z11 | [API reference — endpoints](https://www.zomato.com/developer/integration/api-reference/v1/endpoints) and [webhooks](https://www.zomato.com/developer/integration/api-reference/v1/webhooks) | Detailed operation references linked from Z8–Z10 | Browser navigation returned HTTP 401 and “Please login with your organization email ID first.” Full operation details are `PARTNER_DOCUMENTATION_REQUIRED`. |

Evidence labels: page statements below are `OFFICIAL_PUBLIC_DOCUMENTATION`; code mappings are `REPOSITORY_VERIFIED`; all unexposed schemas/security fields are `PARTNER_CONFIRMATION_REQUIRED` / `NOT_AVAILABLE`. No `AUTHORIZED_PARTNER_DOCUMENTATION` was found in the repository or supplied for this task.

## Direction and public interface model

Z2 describes vendor-to-Zomato communication as JSON REST APIs and Zomato-to-POS updates as configured webhooks. Z5 says the POC creates the POS ID, configures webhook URLs/headers, shares API keys, and coordinates whitelisting. This establishes a high-level direction only. It does **not** establish a production base URL, deployable callback route, complete authentication, versioning, schema, response contract, or availability of sandbox endpoints.

The route and method below are copied only where the public page or the linked operation reference fragment exposed them. A relative path is not a complete URL. Full schema, authentication, response codes, error taxonomy and production availability remain partner-gated.

## Order management operation inventory

| Public operation | Direction | Public method/path evidence | Publicly described purpose | Schema/security/response | Platform mapping and unresolved contract |
|---|---|---|---|---|---|
| Order Relay Webhook | Zomato → POS | Reference link identifies `POST /orders/relay`; vendor callback URL is configured by onboarding. | Receive new orders in real time for POS processing. | Incomplete; linked webhooks reference returns 401. | Candidate for validated event normalization then existing `AggregatorOrderIngress`; external order/item/store IDs and required fields are unknown. Preserve DRAFT; ask for ack deadline, duplicate semantics, event identity, retry and ordering rules. |
| Confirm Order | POS → Zomato | `POST /online-ordering/v1/order/confirm` | Confirm an order relayed to a restaurant. | Incomplete. | Potential outbound action after an authorized internal staff decision; no endpoint client, enum mapping, idempotency, timeout or allowed internal source state established. |
| Reject Order | POS → Zomato | `POST /online-ordering/v1/order/reject` | Operation is listed; its public description repeats “Confirm an order,” so rejection semantics cannot be derived from that sentence. | Incomplete and public description is ambiguous. | Requires exact rejection reasons, item identifiers for IOOS, pre/post-acceptance rules, allowed statuses and reconciliation. Do not map to internal cancellation yet. |
| Mark Order as Ready | POS → Zomato | `POST /online-ordering/v1/order/ready` | Indicate order ready for pickup. | Incomplete. | Candidate outbound event after safe internal readiness; internal `READY` is reachable only from `PREPARING`. Required partner state and actor preconditions unknown. |
| Mark Order as Picked Up | POS → Zomato | `POST /online-ordering/v1/order/pickedup` | Confirm delivery partner pickup. | Incomplete. | No internal lifecycle state uniquely represents pickup; ask whether KOT/order fields or logistics state are expected. |
| Assign Delivery Partner | POS → Zomato | `POST /online-ordering/v1/order/assigned` | Assign a delivery partner to an order. | Incomplete. | No provider logistics/partner assignment API or domain mapping verified. |
| Mark Order as Delivered | POS → Zomato | `POST /online-ordering/v1/order/delivered` | Notify delivery to customer. | Incomplete. | Internal `COMPLETED` is a business transition with inventory/payment consequences; do not equate delivery without contract and business approval. |
| Order Status Update Webhook | Zomato → POS | Reference identifies `POST /vendor-order-status-update`. | Public text says notifications for order rejections and timeouts. | Incomplete. | No exact status enum, source-of-truth rule, event ordering, retry or timeout behavior. Keep received status informational until reconciled. |
| Fetch Order Status Update Webhook | Zomato → POS request against POS callback | Reference identifies `GET /fetch-order-status`; public text says Zomato checks when appropriate POS status updates were not relayed “within given time.” | Reconciliation/status query initiated after a delayed update, according to the description. | Incomplete; trigger interval, query parameters, response schema and deadline unknown. | Existing event ledger is inbound order-event processing, not a queryable Zomato status projection. Requires partner-defined status read model and staleness rules. |
| Delivery Partner Status Update Webhook | Zomato → POS | Reference identifies `POST /order-rider-status-update`. | Keep POS updated about delivery-partner assignment and pickup. | Incomplete. | Logistics updates need separate, validated state storage; not represented by the current Order core status alone. |
| Get Orders Rating | POS → Zomato | Reference identifies `POST /online-ordering/v1/order-analytics/get_orders_rating`. | Retrieve a rating for an order or date. | Incomplete. | Ratings/reporting storage and consent/retention decision not established. |
| Order Rating Update Webhook | Zomato → POS | Reference identifies `POST /push-rating-to-client`. | Operation name indicates rating pushed to client. | Incomplete. | Do not ingest customer feedback until schema, PII policy, retention and ownership are agreed. |
| Update Complaints | POS → Zomato | Reference identifies `POST /online-ordering/v1/complaints/update`. | Submit complaint updates for an order. | Incomplete. | No complaint workflow/state model verified; needs a separate product/domain decision. |
| Complaint Relay Webhook | Zomato → POS | Reference identifies `POST /complaints-relay`. | Notify POS of complaints associated with orders. | Incomplete. | Complaint payload/status, SLA, PII and action workflow unknown. |
| Update Merchant Agreed Cancellation | POS → Zomato | Reference identifies `POST /online-ordering/v1/mac/update`. | Confirm or reject merchant-agreed-cancellation requests. | Incomplete. | Existing `CANCELLED` transition and reason are not proof of matching MAC semantics. Requires policy for late, already-preparing, completed and refunded orders. |
| Merchant Agreed Cancellation Relay | Zomato → POS | Reference identifies `POST /mac-relay`. | Public page identifies a MAC relay webhook. | Incomplete. | Request/response deadline, dispute/approval flow and external reason codes unknown. |
| Get Contact Details | POS → Zomato | Reference identifies `POST /online-ordering/v1/order/get-contact-details`. | Request masked contact details of customers and delivery partners. | Incomplete. | Treat as sensitive personal data. Require authorized access rules, purpose limitation, retention and logging controls before mapping. |

`POST`/`GET` and reference-relative paths above are `OFFICIAL_PUBLIC_DOCUMENTATION` operation-link evidence, not a claim that the operation can be invoked without partner configuration. An operation linked to `/api-reference/` returned 401 during this review.

### Order contract questions and behavioral limits

- Complete versioned request/response JSON schemas, examples and required/optional/null fields.
- Stable external order ID, event ID, restaurant/store ID, item/variant IDs and event-version semantics.
- Authentication scheme, header names, credential format/lifetime/rotation/revocation, webhook verification and environment separation.
- Acknowledgement success status/body, timeout, retry/backoff schedule, duplicate delivery and idempotency key requirements.
- Delivery ordering, replay, late/out-of-order status reconciliation, and status-fetch trigger/deadline.
- Confirmation/rejection time budget; rejection reason enum; whether rejecting after acceptance is allowed; IOOS item identifier/response details.
- Exact meaning of accepted, ready, picked up, delivered, cancelled, returned and merchant-agreed cancellation.
- Financial ownership: item prices, variants, discounts, tax, packaging/delivery charges, rounding, currency and reconciliation/refund behavior.
- Contact-details authorization, masking guarantee, privacy/retention and audit expectations.

## Menu management feature inventory

| Public capability | Direction | Public operation/method/path | Current platform capability and mismatch | Contract gap / phase |
|---|---|---|---|---|
| Delivery menu create/update | POS → Zomato | Add Menu: `POST /online-ordering/v3/menu/add` | Catalog CRUD exists internally; no Zomato export/sync, external item ID map, or moderation lifecycle. | Request schema, full-replacement vs patch, validation response and moderation contract required. Later phase; not Prompt 072 implementation. |
| Delivery menu retrieval | POS → Zomato | Get Menu: `POST /online-ordering/v3/menu/get` | No Zomato menu retrieval client or reconciliation. | Semantics, filters, pagination and source-of-truth required. Later phase. |
| Menu processing result | Zomato → POS | `POST /menu-processing-callback` reference; operation named “Menu Processing Status Webhook.” | No partner callback/status model. | Result schema, item-level errors, correlation/version and retries required. Later phase. |
| Menu moderation result | Zomato → POS | `POST /menu-moderation-callback` reference; moderation status webhook. | No aggregator menu moderation workflow. | Moderation states, on-hold/remediation rules and item references required. Public critical list classifies moderation notification within six months after integration, but POC must confirm current launch gate. Later phase. |
| Item stock/out of stock | POS → Zomato | Update Stock Status: `POST /online-ordering/v3/menu/item/stock` | Catalog has availability attributes, but no mapping to Zomato item IDs or outbound stock sync. | Toggle semantics, item/variant/category scope, batching, idempotency and retry required. Later phase. |
| Variants/add-ons/modifiers | POS ↔ Zomato | No exact separate public operation verified in page reviewed. Menu examples/schema are behind partner login. | Orders accept internal modifier IDs; no external modifier crosswalk. | `PARTNER_SCHEMA_REQUIRED`; confirm supported nesting and required compatibility before scope. |
| Categories/subcategories and day/time schedules | POS → Zomato | Critical list requires adding categories/subcategories, day/time schedules, category OOS and category timings; detailed schemas gated. | Catalog category/menu entities exist; no evidenced Zomato publishing/schedule synchronization. | Time zone, schedule recurrence, category inheritance and OOS scope required. Later phase. |
| Prices, packaging/delivery charges, taxes | POS → Zomato | Critical list says managing PC/DC/taxes; detailed operation/schema gated. | Internal pricing/charge rules exist; no partner financial mapping/reconciliation. | Exact tax/charge model, ownership, rounding, caps, currency and change acceptance required before implementation. |
| Dietary/category tags | POS → Zomato | Detailed item contract not publicly accessible in reviewed endpoint pages. | No Zomato field mapping verified. | `PARTNER_SCHEMA_REQUIRED`; do not infer current catalog fields as partner equivalents. |

## Outlet management feature inventory

| Public capability | Direction | Public operation/method/path | Existing capability / gap | Contract and phase |
|---|---|---|---|---|
| Delivery charge | POS → Zomato | Update Delivery Charge (V2): `POST /online-ordering/v3/restaurant/delivery-charge/update`; description mentions conditions such as order value, time, distance. | No outbound Zomato outlet-charge client or documented domain mapping. | Conditional pricing schema and ownership/reconciliation required; later phase. |
| Delivery status | POS ↔ Zomato | Get: `POST /online-ordering/v1/restaurant_delivery_status/get`; Update: `POST /online-ordering/v1/restaurant_delivery_status/update`; serviceability callback reference identifies `POST /outlet-serviceability-status`. | No aggregator availability synchronization workflow. | Status enum, callback authentication, desired/observed state and conflict ownership required; later phase. |
| Delivery timings | POS → Zomato | Get: `POST /online-ordering/v1/restaurant/delivery-time/get`; surge add: `POST /online-ordering/v1/restaurant/delivery-time/add_surge`; Zomato timings get: `POST /online-ordering/v1/restaurant/zomato-delivery-timings/get`. | Existing outlet context/settings do not establish Zomato timing compatibility or sync. | Time zone, schedules, exception rules and surge updates required; later phase. |
| Logistics status | POS ↔ Zomato | Get `POST /online-ordering/v1/restaurant/logistics-status/get`; self-delivery serviceability update `POST /online-ordering/v1/restaurant/logistics-status/update_self_delivery_serviceability`. | No Zomato logistics state mapping or self-delivery capability integration. | Meaning of Zomato vs self-delivery capability and authorized updates required; later phase. |
| Outlet/store mapping | Setup / partner-configured | Zomato POC creates POS ID and configures webhook URLs; vendor onboarding collects environment base URLs. No complete public store mapping schema verified. | Internal mapping stores restaurant/outlet IDs and external account reference, but has no verified Zomato store-ID contract. | Obtain identifier cardinality and crosswalk ownership; required before any adapter. |

## Authentication, webhook security and reliability

| Topic | What is verified | What is not available | Existing boundary / required action |
|---|---|---|---|
| Outbound API auth | Z5 says API keys are shared by the Zomato POC and webhook header/auth details are configured. `OFFICIAL_PUBLIC_DOCUMENTATION`. | Scheme, header name, format, signing, token scope/expiry/rotation/revocation and per-environment rules. `PARTNER_DOCUMENTATION_REQUIRED`. | Use a future approved credential resolver; repository currently has no resolver, rejects credential input, and refuses activation. |
| Webhook auth | Onboarding requires configured webhook headers including authentication details. | Signature, HMAC/hash algorithm, key ID, timestamp, canonical bytes, tolerance, replay window and source-IP requirements. Do not infer. | Existing adapter interface receives raw bytes and headers before normalization. Implement verifier only from authorized contract. |
| Raw body | Repository route requires captured raw bytes and refuses to proceed without them; public partner signature format unknown. | Whether Zomato signs raw bytes or uses another mechanism. | Current 256 KiB limit is application behavior; partner limit/large-order payload expectation must be confirmed. |
| Acknowledgement/retries | Public docs identify order relay, order-status and fetch-status flows; milestones require mock/E2E testing. | Required HTTP ack/body, delivery retry schedule, timeout, duplicate semantics and backoff. | Existing processing returns 202 for a newly received event and 200 for duplicate delivery; this is the platform contract, not a Zomato-verified ack contract. Ask Zomato to approve/adapt. |
| Idempotency | Repository event unique key is `(integration_id, external_event_id)`; raw payload digest detects same ID with different body. Order idempotency key is derived from mapping + event ID. | Zomato event ID stability, replay guarantee and event ID reuse policy. | Map only after schema confirms durable identity; collisions with different digest are conflict, never silently overwrite. |
| Retry/recovery | Repository ledger stores event attempts/backoff; retry is opt-in sequential worker and manual capability-gated retry. | Partner redelivery interplay and retryable/permanent response taxonomy. | Align server retry, manual retry, callback ack and provider retry to prevent duplicate effects and retry storms. |
| Ordering/status reconciliation | Public fetch-order-status operation exists if POS status is not relayed “within given time”; delivery-rider status webhook is documented. | Actual time, status ordering/version, stale-event resolution and source precedence. | Existing event ledger handles inbound new-order work only; requires new reconciliation projection after contract. |
| Rate limits | No verified public numeric limit in reviewed public documentation. | Quotas, throttling headers, 429 behavior and retry-after contract. | Platform's optional distributed rate-limit controls are not evidence of Zomato quotas. Ask for limits and test behavior. |
| IP whitelisting | Public pre-integration page requests domains, test-store emails and IPs for whitelisting. | Direction, CIDRs, port/protocol, update process and production/sandbox distinction. | Determine ingress/egress paths and operate allowlists through approved network controls. |
| Sandbox/production | Public milestone says mock server then E2E with actual endpoints; onboarding form asks environment-specific base URLs. | Actual sandbox endpoint, parity, account provisioning and switching procedure. | Application mode enum SANDBOX/PRODUCTION is metadata only; it does not create or validate environments. |
| Correlation/errors | Repository has request/correlation context and sanitized error classifications. | Zomato correlation ID, error response envelope and support references. | Ask for pass-through requirements and support diagnostics; do not log keys, raw payloads or masked customer contact. |

## Official public references versus partner-gated material

The public overview and API feature pages expose operation names/descriptions and some relative paths. They do not expose complete request/response schemas in the browser content reviewed. Clicking the official API-reference routes returned 401 with the message “Please login with your organization email ID first.” Treat the operation inventory as discovery only. Request access through the Zomato POC; do not scrape protected endpoints or use guessed credentials.

No partner forms were submitted, no emails were sent, and no external API request was made.
