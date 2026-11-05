# Payments Workspace API Contract

## Scope and audit result

The Payments workspace uses the existing Payments module and its local/manual refund contract. No gateway, settlement provider, background worker, schema change, or API endpoint is introduced by this integration.

The active Angular route now reads canonical payments and refunds from PostgreSQL-backed APIs. The older demo-only Payments UX service remains unused by the production route; its fixtures are not presented as financial records.

## Existing routes and response shapes

All routes are under `/api/v1`. Payment/refund read and mutation controllers return the actual domain value directly, except paged collection endpoints:

| Route | Response shape | Capability | Notes |
|---|---|---|---|
| `GET /payments` | `{ data: Payment[], pagination }` | `payments.READ` at restaurant scope | Paged; filters below. |
| `GET /payments/:id` | `Payment` | `payments.READ`, resolved against the persisted outlet | Raw payment record; no order/customer join. |
| `GET /payments/:id/status-history` | `PaymentStatusHistory[]` | `payments.READ`, resolved against the persisted outlet | Ordered oldest first. |
| `GET /payments/refunds` | `{ data: Refund[], pagination }` | `refunds.READ` at restaurant scope | Paged; filters below. |
| `GET /payments/refunds/:id` | `Refund` | `refunds.READ`, resolved against the persisted outlet | Includes payment/order IDs, but no payment join or refund status-history endpoint. |
| `POST /payments/refunds/:id/process` | Updated `Refund` | `refunds.PROCESS`, resolved against the persisted outlet | Body may be `{}` or `{ "idempotencyKey": "..." }`; `Idempotency-Key` and `x-idempotency-key` headers are also accepted. |

Errors use the established API error response, including an error code/message and request/correlation identifiers where available. Relevant statuses are `400` for invalid state/validation, `401` for missing or invalid authentication, `403` for authorization or selected-context denial, `404` for a missing resource, and `409` for idempotency conflicts.

Payment and refund fields are server-controlled: IDs, record numbers, lifecycle states, timestamps, allocated totals, and processing outcomes are not supplied by this UI. A payment includes its `orderId`, `paymentNumber`, method, currency, `amount`, `tipAmount`, `totalAmount`, received/change amounts, status, timestamps, optional recorded reference, and notes. A refund includes its `refundNumber`, `paymentId`, `orderId`, status, amount, reason, optional recorded reference, timestamps, creator, and optional `processedAt`. Refund responses do not expose currency; the UI only displays it on a refund detail/related-refund view when it has separately loaded the associated payment under `payments.READ`.

## Pagination, ordering, and filters

Both list endpoints default to page 1 and page size 20. `pageSize` is limited to 100. The response has `pagination: { page, pageSize, total, totalPages }`; `totalPages` is at least 1 even for an empty result. The default order is `createdAt DESC`, with `id DESC` as a deterministic tie-breaker so adjacent pages remain stable for equal sort values.

Supported payment list filters:

- `status`: `PENDING`, `AUTHORIZED`, `CAPTURED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, or `CANCELLED`.
- `paymentMethod`: `CASH`, `CARD`, `UPI`, `WALLET`, `BANK_TRANSFER`, or `OTHER`.
- `orderId`, `fromDate`, `toDate`, and `search` (payment number or recorded reference).
- `page`, `pageSize`, `sortBy` (`createdAt`, `updatedAt`, `paymentNumber`, `status`, `paymentMethod`), and `sortOrder` (`asc`, `desc`).

Supported refund list filters:

- `status`: `PENDING`, `PROCESSED`, `FAILED`, or `CANCELLED`.
- `paymentId`, `orderId`, `fromDate`, `toDate`, and `search` (refund number or reason).
- `page`, `pageSize`, `sortBy` (`createdAt`, `updatedAt`, `refundNumber`, `status`), and `sortOrder` (`asc`, `desc`).

`restaurantId` and `outletId` remain accepted by the existing API contract. The list controller replaces `restaurantId` with the authenticated request context and replaces `outletId` whenever an outlet is selected. With restaurant-only context, a supplied outlet filter can only narrow results within that restaurant. The Angular client sends the selected restaurant/outlet and never follows client-side pagination beyond the requested page.

## Tenant and authorization behavior

The authenticated request carries canonical context using the existing `X-Organization-Id`, `X-Workspace-Id`, `X-Restaurant-Id`, and `X-Outlet-Id` headers. The authentication middleware validates supplied tenant hierarchy against the authenticated organization; the Payments APIs authorize against the persisted resource scope, not a client-supplied resource ID.

List queries are bounded to the canonical restaurant and selected outlet. For payment/refund ID routes, when a restaurant or outlet context is supplied, the persisted record must match that selected context; a cross-context guessed ID is denied with `403`. Resource authorization also resolves the actual record's outlet and applies the existing capability and assignment rules. The Angular interceptor strips forged context headers and supplies the selected context. A missing context cannot be used to expand collection scope because collection authorization requires restaurant context.

The Payments navigation remains guarded by the existing `payments.READ` requirement. Refund collection/detail requests additionally require `refunds.READ`. The process action requires an effective `refunds.PROCESS` grant at the API's existing restaurant capability requirement; the UI hides it unless the backend-loaded capability state currently permits it. The server remains authoritative.

## Manual processing semantics

The process command accepts no reason, provider reference, or processing result. Its optional idempotency key may be supplied in the body or supported header. The UI sends one request with a fresh key after an explicit confirmation and disables repeat submission while it is in flight.

The backend locks the associated payment before the refund, requires the refund to be `PENDING`, and requires the payment to be `CAPTURED` or `PARTIALLY_REFUNDED`. It marks the refund `PROCESSED`, sets `processedAt`, updates the payment to `PARTIALLY_REFUNDED` or `REFUNDED` based on processed refund totals, appends the payment status-history transition, and records a `REFUND_PROCESSED` audit event. It does not contact a provider. There is no separate refund status-history endpoint/table.

`PENDING` means a manual refund record is awaiting operational handling, not returned funds. `PROCESSED` means the local command recorded the manual processing step; it does not confirm a monetary return. The UI uses “Manual refund marked processed” and states that no provider confirms the return. Only `PENDING` refunds can be processed. `PROCESSED`, `FAILED`, and `CANCELLED` are terminal; no retry from failed/cancelled is added.

With the same idempotency key and payload, a replay returns the stored response. Concurrent or repeated commands without a replayable key cannot create a second processing effect because the payment/refund lock order and pending-state check serialize the transition; an already-processed refund is rejected as invalid state. A different payload under the same key returns the established `409` conflict.

## Financial values, history, and limitations

The list/detail APIs do not supply authoritative `refundedAmount`, `pendingRefundAmount`, or `remainingRefundableAmount` aggregates. The workspace therefore does not compute or label those as authoritative. Payment `amount` and `totalAmount` are shown separately, and associated refund rows remain individually visible. Payment status history is read from the existing endpoint; refund audit events are not exposed through a read endpoint and no refund history is fabricated.

The API returns order IDs, not order numbers, and does not join customer or order detail. The workspace links payment/refund details and the existing Order detail's canonical financial disposition; it does not invent missing order references, customer names, provider references, currencies, settlement totals, or refund-history rows.

There is no integrated payment provider, gateway call, automatic settlement, outbox, reconciliation job, or external confirmation. Cash returns still require physical handling; digital-method actions must occur outside this application before the authorized local process command is recorded.
