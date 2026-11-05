# Payments & Billing Backend Architecture

## Scope

- Internal payment recording and billing foundation.
- Payment lifecycle, refund lifecycle, payment allocations, numbering, idempotency, audit, authorization, and tenant isolation.
- No external gateway integration, settlement, accounting, or inventory changes.

## Module Layout

- `domain/` defines payment, refund, status-history, allocation, numbering, and repository contracts.
- `application/` contains decimal-safe money helpers, state-machine enforcement, idempotent command wrappers, refund balance checks, and audit writes.
- `infrastructure/` contains Sequelize models, repositories, and migrations.
- `presentation/` contains Joi validators, controllers, and route wiring.

## Financial Rules

- `totalAmount = amount + tipAmount`.
- Cash payments compute `changeAmount = receivedAmount - totalAmount`.
- Non-cash payments do not generate cash change.
- All money calculations use bigint-backed helpers rather than floating-point arithmetic.

## State Machines

- Payments: `PENDING -> AUTHORIZED -> CAPTURED -> PARTIALLY_REFUNDED -> REFUNDED` with `FAILED` and `CANCELLED` as terminal non-refund states.
- Refunds: `PENDING -> PROCESSED -> FAILED -> CANCELLED`.
- Payment status history is append-only; updates and deletes are not exposed.

## Numbering And Idempotency

- Payment and refund numbers use dedicated counters scoped by restaurant/outlet and reset frequency.
- Idempotency keys are namespaced internally by command type so payment creation, capture, cancellation, refund creation, refund processing, and refund cancellation do not collide.
- Replays return the original logical result without duplicating numbers, history rows, or audit records.

## API Surface

- `GET /api/v1/payments`
- `POST /api/v1/payments`
- `GET /api/v1/payments/:id`
- `POST /api/v1/payments/:id/transition`
- `POST /api/v1/payments/:id/capture`
- `POST /api/v1/payments/:id/cancel`
- `GET /api/v1/payments/:id/status-history`
- `GET /api/v1/payments/refunds`
- `POST /api/v1/payments/refunds`
- `GET /api/v1/payments/refunds/:id`
- `POST /api/v1/payments/refunds/:id/process`
- `POST /api/v1/payments/refunds/:id/cancel`

## Database Schema

- `payments`
- `payment_status_histories`
- `payment_allocations`
- `refunds`
- `payment_number_counters`
- `refund_number_counters`
- `payment_idempotency_keys`

The migration uses restrictive foreign-key behavior and unique scope constraints; it does not rely on `sequelize.sync()`.

## Security Boundary

- Validators reject unknown payload fields.
- Sensitive card values such as PAN and CVV are not modeled or accepted by the payment API.
- Only safe metadata such as identifiers and references are persisted.

## Known Limitations

- External gateways are intentionally deferred.
- Accounting and settlement are intentionally deferred.
- Live PostgreSQL migration/bootstrap was exercised against local PostgreSQL 18, but the 033D concurrency verification still needs another pass to complete the 10-way numbering run cleanly.
- Refund history is modeled through refund persistence and audit records; there is no separate refund-history table in the current contract.