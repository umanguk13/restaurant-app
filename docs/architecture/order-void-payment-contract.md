# Order Void and Payment Contract

## Contract audit

The Payments module is a local PostgreSQL financial-recording contract. It has no external payment provider, provider adapter, settlement integration, outbox, or reconciliation worker.

### Canonical records

- `payments` stores the original order payment.
- `payment_status_histories` stores append-only payment state changes.
- `payment_allocations` links a payment amount to its order.
- `refunds` stores refund requests and outcomes while preserving the original payment.
- `payment_idempotency_keys` protects payment and refund commands.
- Audit events record refund creation, processing, and cancellation. There is no separate refund-status-history table.

Payments support `CASH`, `CARD`, `UPI`, `WALLET`, `BANK_TRANSFER`, and `OTHER`. Split tender is represented by multiple canonical payment rows for the same order.

### Existing states and APIs

Payment states are `PENDING`, `AUTHORIZED`, `CAPTURED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, and `CANCELLED`.

Refund states are `PENDING`, `PROCESSED`, `FAILED`, and `CANCELLED`.

Allowed state transitions:
- Payments: `PENDING -> AUTHORIZED | FAILED | CANCELLED`; `AUTHORIZED -> CAPTURED | FAILED | CANCELLED`; `CAPTURED -> PARTIALLY_REFUNDED | REFUNDED`; `PARTIALLY_REFUNDED -> REFUNDED`.
- Refunds: `PENDING -> PROCESSED | FAILED | CANCELLED`; the other refund states are terminal.

Existing endpoints:
- `GET /api/v1/payments`
- `GET /api/v1/payments/:id`
- `GET /api/v1/payments/:id/status-history`
- `POST /api/v1/payments`
- `PATCH /api/v1/payments/:id`
- `POST /api/v1/payments/:id/transition`
- `POST /api/v1/payments/:id/capture`
- `POST /api/v1/payments/:id/cancel`
- `POST /api/v1/payments/refunds`
- `GET /api/v1/payments/refunds`
- `GET /api/v1/payments/refunds/:id`
- `POST /api/v1/payments/refunds/:id/process`
- `POST /api/v1/payments/refunds/:id/cancel`

Payment operations use `payments.READ`, `CREATE`, `UPDATE`, `TRANSITION`, `CAPTURE`, and `CANCEL`, scoped to the restaurant. Refund operations use `refunds.READ`, `CREATE`, `PROCESS`, and `CANCEL`, also scoped to the restaurant on their own routes. Payment and refund routes resolve authorization against persisted payment/refund scope. Completed-order void always requires `orders.CANCEL`; when void creates a new pending refund it independently requires `refunds.CREATE` at the persisted outlet.

Standalone payment and refund commands support `Idempotency-Key` through `payment_idempotency_keys`; same-key payload conflicts return the existing conflict response. The order cancel contract does not have an idempotency-key API. A row-locked terminal `VOIDED` transition ensures retries cannot create another pending refund or inventory reversal.

### Provider and failure semantics

There is no gateway call that can confirm money movement. `PENDING` therefore means a manual refund record has been prepared, not that cash or digital funds were returned. `PROCESSED` is set only by the separately authorized process operation. No order-void code marks a refund processed.

`FAILED` exists in the refund state model, but the current public API does not expose a provider-failure transition. There is no ambiguous provider outcome because no provider is integrated.

### Order contract

`POST /api/v1/orders/:id/cancel` remains the only completed-order void entry point:

- pre-completion orders become `CANCELLED`;
- completed orders become `VOIDED`;
- `orders.CANCEL` remains mandatory;
- direct generic transitions to `VOIDED` remain forbidden;
- inventory reversal uses the persisted consumption snapshot in the same transaction.
- migration `033-add-completed-order-void` is the existing void migration; the integration adds no migration.

## Integration decision

This is **Case A** for local/manual refunds. The usable existing contract can safely create `PENDING` refund records. It cannot safely claim that a refund was processed automatically.

For a completed-order void:

1. Lock the order.
2. Lock canonical payments in stable ID order.
3. Lock their refunds in stable ID order.
4. Derive processed, pending, and still-unreserved amounts from persisted rows.
5. Re-evaluate `refunds.CREATE` at the persisted outlet when a refundable captured amount exists.
6. Create one pending manual refund for each remaining captured amount.
7. Reverse inventory and update the order/history/audit records in the same PostgreSQL transaction.

Pending and processed refunds both reserve refundable balance. Cancelled and failed refunds do not. A retry cannot create another refund because a successful void makes the order terminal; concurrent requests serialize on the order lock.

Refund processing locks the payment before locking the refund, matching the void transaction's payment-then-refund order.

## Financial disposition response

Order detail and the successful void response expose `financialDisposition`:

- `mode` is `NOT_APPLICABLE` when no canonical payments exist and `MANUAL` otherwise;
- every canonical payment retains its real payment status and method;
- every refund retains its real `PENDING`, `PROCESSED`, `FAILED`, or `CANCELLED` status;
- totals distinguish pending, processed, and still-refundable amounts.

The response is derived from backend records. The browser cannot supply payment IDs, statuses, or refund amounts to the void operation.

The Orders detail view displays the canonical payment/refund disposition and requires explicit confirmation before void. Its action visibility uses the backend-provided unreserved refundable balance; logout and outlet-context changes clear the order/payment data.

## Supported and unsupported behavior

- All currently modeled payment methods can receive a local pending manual-refund record.
- No method is automatically reported as returned or settled.
- Cash still requires the operator to perform the physical cash return before separately processing the refund.
- Card, UPI, wallet, bank-transfer, and other refunds have no provider automation.
- Pending refunds are recovered through the existing refund detail and process/cancel operations.
- A cancelled or failed refund releases its amount for a later authorized refund request.
- No migration is needed; the existing payment, refund, history, idempotency, and audit schema is sufficient.
