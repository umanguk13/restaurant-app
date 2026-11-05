# Orders Architecture

The backend orders module lives under `server/src/modules/orders/` and implements the restaurant-scoped order lifecycle slice.

## Verified entities

- Order
- OrderItem
- OrderItemModifier
- OrderDiscount
- OrderTax
- OrderPayment
- OrderStatusHistory
- OrderNumberCounter
- OrderIdempotencyKey

## Ownership model

- Order belongs to a restaurant and may optionally belong to an outlet.
- OrderItem belongs to an order.
- OrderItemModifier belongs to an order item.
- OrderDiscount, OrderTax, and OrderPayment belong to an order.
- OrderStatusHistory belongs to an order.
- OrderNumberCounter is scoped by restaurant, outlet, reset frequency, and period key.
- OrderIdempotencyKey is scoped by restaurant, outlet, and idempotency key.

## Verified rules

- Order totals are computed by the server; clients do not supply trusted totals.
- Order creation snapshots item prices, modifier adjustments, and tax amounts at write time.
- Historical orders are not recalculated from current catalog data.
- Order numbers are allocated transaction-safely and are unique within the configured scope.
- Idempotency keys deduplicate repeat submission of the same order payload.
- Draft orders can be updated; non-draft orders use status transitions.
- Invalid lifecycle transitions are rejected.
- Order lifecycle changes are audited and authorization-protected through the existing capability model.

## Lifecycle

- Draft orders are the editable order shape.
- Placing an order transitions `DRAFT -> PLACED`.
- Confirming an order transitions `PLACED -> CONFIRMED`.
- Operational preparation transitions continue through `PREPARING -> READY -> COMPLETED`.
- Cancellation is allowed from the valid lifecycle states and is recorded with a reason when provided.

## Numbering

- Numbering uses the restaurant/outlet scope, reset frequency, and period key from the existing settings model.
- Supported reset frequencies are `NEVER`, `DAILY`, `MONTHLY`, and `YEARLY`.
- The sequence is backed by a database uniqueness constraint plus an atomic increment statement.

## Calculation

- Line subtotal is `quantity * unitPrice`.
- Order subtotal is the sum of line subtotals.
- Grand total is derived from subtotal, discount total, tax total, service charge total, and rounding adjustment.
- Financial math uses decimal-safe helpers instead of floating-point arithmetic.

## Discounts

- Order discounts support `PERCENTAGE` and `FIXED` snapshots.
- Discounts are capped so they do not exceed the applicable amount.

## Taxes

- Taxes are stored as snapshots with the tax category name, rate, taxable amount, and final amount.
- Historical orders do not depend on current tax-category values to reconstruct totals.

## Payments

- OrderPayment exists as a foundation for payment lifecycle tracking.
- Supported methods and statuses are constrained by the shared enum model.
- The backend does not integrate a payment gateway in this slice.

## Idempotency

- Idempotency keys are scoped by restaurant, outlet, and key value.
- Successful retries return the previously created order when the payload hash matches.
- Conflicting payloads are rejected.

## Audit

- Order creation, update, placement, confirmation, cancellation, and explicit status changes are audited.
- The audit payload preserves tenant context, actor context, request id, resource id, and before/after state.

## Known limitations

- Live PostgreSQL concurrency was not verified in this environment.
- Service-charge rules are stored and preserved, but a richer service-charge configuration workflow is intentionally deferred.
- Payment gateway processing is intentionally out of scope for this checkpoint.

## Persistence notes

- The orders migration creates dedicated tables for orders, items, item modifiers, discounts, taxes, payments, status history, number counters, and idempotency keys.
- Item, discount, tax, and payment rows are stored as snapshots so later catalog changes do not rewrite historical orders.
- Tax allocation is stored per line item and aggregated back to the order totals.

## API surface

The documented orders routes are the actual implemented backend routes:

- `GET /api/v1/orders`
- `GET /api/v1/orders/{id}`
- `POST /api/v1/orders`
- `PATCH /api/v1/orders/{id}`
- `POST /api/v1/orders/{id}/place`
- `POST /api/v1/orders/{id}/confirm`
- `POST /api/v1/orders/{id}/cancel`
- `POST /api/v1/orders/{id}/status`
- `GET /api/v1/orders/{id}/status-history`

List endpoints use the shared `data` plus `pagination` envelope. Mutation endpoints use `data` plus an optional `message` field.

## Capability model

Orders use the existing scoped permission family:

- `orders.read.*`
- `orders.create.*`
- `orders.update.*`
- `orders.place.*`
- `orders.confirm.*`
- `orders.cancel.*`
- `orders.status.*`

The request must still resolve against the requested tenant scope before those capabilities are evaluated.

## POS integration contract

The authenticated Angular POS reads active menu items from
`GET /api/v1/menu-items` in the selected restaurant/outlet context and creates
orders through `POST /api/v1/orders`. Menu-item IDs and quantities are the only
trusted composition inputs; the POS does not submit price, discount, tax, or
total values. The Orders use case resolves current item availability and price,
snapshots supported modifiers/taxes, and returns the canonical order and
server-calculated totals. The create request uses the existing optional
`Idempotency-Key` header; identical retries replay the same order and a
different payload with the same key conflicts.

Orders calls require the selected organization, workspace, and restaurant
context. The create body must match those context headers, including the
selected outlet. List queries are constrained to the selected restaurant and,
when selected, the exact outlet. Detail and mutation requests resolve the
order's stored scope and conceal orders outside the selected context as not
found. Each operation still performs backend capability and assignment
authorization; Angular navigation and button checks are UX only.

The capability set is `orders.READ`, `orders.CREATE`, `orders.UPDATE`,
`orders.PLACE`, `orders.CONFIRM`, `orders.CANCEL`, and `orders.STATUS`, at the
selected restaurant or outlet scope. POS also requires `menu-items.READ` to
load the catalog. Draft updates use `PATCH /orders/{id}`; the POS detail editor
supports item quantities and notes. Backend draft rules, pricing, and
validation remain authoritative.

The Angular lifecycle controls use only the backend transition graph:

| Current status | Supported next status | Route |
| --- | --- | --- |
| `DRAFT` | `PLACED`, `CANCELLED` | `/place`, `/cancel` |
| `PLACED` | `CONFIRMED`, `CANCELLED` | `/confirm`, `/cancel` |
| `CONFIRMED` | `PREPARING`, `CANCELLED` | `/status`, `/cancel` |
| `PREPARING` | `READY` | `/status` |
| `READY` | `COMPLETED` | `/status` |
| `COMPLETED`, `CANCELLED` | none | — |

The only existing Orders realtime events are `ORDER_PLACED` and
`ORDER_STATUS_CHANGED`; no order-created event is defined. The Orders view
subscribes to `operations.orders` or its selected-outlet channel and invalidates
list/detail data only for events matching its current context. API responses
refresh local data immediately, so the UI remains functional while offline or
disconnected.

API failures preserve backend status and safe messages. The POS retains its
cart after failed creation and blocks duplicate submission while a request is
pending. Orders distinguishes not-found, forbidden, validation/conflict, and
recoverable server/network states.
