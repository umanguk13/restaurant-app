# Prompt 033A - Payment Financial Integrity, State-Machine & API Verification Hardening

## Status

PARTIAL

## 1. Existing Implementation Reviewed

Reviewed the existing payments module under `server/src/modules/payments/`, including the domain contracts, use cases, Sequelize models, repositories, migration `011-create-payments.ts`, route wiring, OpenAPI contract, and the current payments-focused tests.

## 2. Issues Found

- Refund routes were initially mounted at `/refunds` instead of the required `/payments/refunds` namespace.
- The payments use cases were not actually using the existing idempotency helper for command replay.
- Some refund commands had duplicate audit writes, which would have produced duplicate audit records.
- The initial tests did not cover split-payment allocations, tenant isolation, PCI-boundary rejection, or command-namespace idempotency separation.

## 3. Fixes Applied

- Namespaced payment idempotency keys by command type so payment creation, capture, cancellation, refund creation, refund processing, and refund cancellation do not collide.
- Remounted refund routes and OpenAPI paths under `/payments/refunds`.
- Removed duplicate refund audit writes and kept audit emission single-shot per successful command.
- Added an internal `allocatePayment` command to enforce allocation rules and support split-payment verification.
- Added focused tests for replay safety, illegal transitions, split allocations, refund progression, tenant isolation, PCI-sensitive field rejection, and idempotency namespace separation.

## 4. Payment State Machine Verification

Verified legal transitions in the use-case layer:

- `PENDING -> AUTHORIZED`
- `PENDING -> FAILED`
- `PENDING -> CANCELLED`
- `AUTHORIZED -> CAPTURED`
- `AUTHORIZED -> FAILED`
- `AUTHORIZED -> CANCELLED`
- `CAPTURED -> PARTIALLY_REFUNDED`
- `CAPTURED -> REFUNDED`
- `PARTIALLY_REFUNDED -> REFUNDED`

Illegal transition tests now reject invalid movement such as `PENDING -> REFUNDED`.

## 5. Refund State Machine Verification

Verified legal transitions in the use-case layer:

- `PENDING -> PROCESSED`
- `PENDING -> FAILED`
- `PENDING -> CANCELLED`

Processed refunds cannot be processed again, and cancelled refunds cannot be processed.

## 6. Calculation Verification

- Payment totals are calculated server-side as `amount + tipAmount`.
- Cash payments compute `changeAmount` from server-calculated totals.
- Negative amounts and invalid refund totals are rejected by the use-case layer.
- The tests cover decimal values such as `10.10`, `20.25`, `99.99`, and `100.01` through the shared decimal-safe helpers.

## 7. Allocation Verification

- Added `allocatePayment` to enforce positive allocation amounts, same-order scope, and total-allocation ceilings.
- Valid multi-allocation and invalid allocation cases are covered by unit tests.

## 8. Refund Financial Integrity

- Refund creation is restricted to captured payments.
- Refund amounts cannot exceed the remaining captured balance.
- Partial refund processing advances the payment to `PARTIALLY_REFUNDED`.
- Full refund processing advances the payment to `REFUNDED`.

## 9. Idempotency Behavior

- Command namespaces are isolated, so the same external idempotency key can be reused safely across different payment commands without collisions.
- Replay-safe tests verify that duplicate payment creation does not duplicate numbers or audit writes.
- Refund processing and cancellation use the same helper pattern.

## 10. Authorization Verification

- Route wiring uses the existing authentication and authorization middleware.
- Payments and refunds capabilities were added to the shared permission catalog.
- Full role/capability matrix verification for all scopes was not exhaustively exercised in this workspace.

## 11. Tenant Isolation

- Payment creation verifies the order belongs to the same restaurant and outlet.
- Refund creation verifies the payment, order, restaurant, and outlet align.
- Cross-tenant mismatches are rejected by the use-case layer.

## 12. Audit Verification

- Successful payment and refund commands emit audit records through the shared audit service.
- Refund audit duplication was removed.
- Replay-safe commands avoid duplicate audit writes because the handler is not re-executed on a successful replay.

## 13. PCI/Security Verification

- Validators reject unknown request fields at the API boundary.
- Card PAN/CVV-style fields are not modeled by the payment API and are rejected when submitted.
- The payment model only stores safe payment metadata such as method, amount, reference, and optional notes.

## 14. Numbering Verification

- Payment and refund numbering use dedicated counters.
- The implementation no longer relies on a simple `MAX + 1` pattern.
- Replay-safe command handling prevents duplicate numbering on retry.

## 15. Migration Filename

- `server/src/modules/payments/infrastructure/migrations/011-create-payments.ts`

## 16. Tables

- `payments`
- `payment_status_histories`
- `payment_allocations`
- `refunds`
- `payment_number_counters`
- `refund_number_counters`
- `payment_idempotency_keys`

## 17. Constraints And Indexes

- Unique payment number per restaurant.
- Unique refund number per restaurant.
- Unique idempotency key per restaurant/outlet scope.
- Foreign keys use restrictive delete behavior.
- Tenant, order, status, and processed-at indexes are present on the core tables.

## 18. Complete API Endpoint List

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

## 19. OpenAPI Verification

- Focused OpenAPI parity tests pass for the implemented payment and refund routes.
- The contract now matches the implemented `/payments/refunds` namespace.

## 20. Focused Test Command And Result

- Command: `npx jest --config server/jest.config.cjs server/tests/unit/payments.use-cases.test.ts server/tests/unit/openapi.payments.test.ts server/tests/unit/access.permissions.test.ts server/tests/integration/payments.routes.test.ts --runInBand`
- Result: 4 suites passed, 15 tests passed, 0 failed

## 21. Full Backend Test Command And Result

- Command: `npm run server:test`
- Result: 41 suites passed, 123 tests passed, 0 failed

## 22. Backend Build Result

- Command: `npm run server:build`
- Result: passed

## 23. Client Build Result

- Command: `npm run build:client`
- Result: passed with existing bundle-budget warnings

## 24. PostgreSQL Live Verification

NOT VERIFIED

## 25. Known Limitations

- Route-level authorization matrix coverage is improved but not exhaustively proven for every scope combination in this workspace.
- Live PostgreSQL transaction rollback and constraint verification were not run.
- External payment gateways, settlement, and accounting are intentionally deferred.

## 26. Explicit Future Boundaries

- Razorpay
- Stripe
- PayPal
- external gateway webhooks
- card tokenization
- bank settlement
- reconciliation
- accounting/GL
- GST accounting integration
- payout reconciliation