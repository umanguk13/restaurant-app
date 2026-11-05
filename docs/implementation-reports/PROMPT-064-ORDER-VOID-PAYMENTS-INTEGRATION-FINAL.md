# Prompt 064 - Order Void Payments Integration

## 1. Final status

**COMPLETE**

The supported contract is a local/manual refund workflow. A completed-order void creates authoritative pending refund records for remaining captured amounts, atomically with the existing inventory reversal and order transition. It never claims that money was returned until the separately authorized existing refund process operation records `PROCESSED`.

## 2. Payment-contract audit

The detailed audit is in `docs/architecture/order-void-payment-contract.md`.

- Canonical payment states: `PENDING`, `AUTHORIZED`, `CAPTURED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, `CANCELLED`.
- Canonical refund states: `PENDING`, `PROCESSED`, `FAILED`, `CANCELLED`.
- Methods: `CASH`, `CARD`, `UPI`, `WALLET`, `BANK_TRANSFER`, `OTHER`.
- Multiple payments per order support split tender.
- The repository has no payment provider, provider reference lifecycle, outbox, settlement worker, or reconciliation worker.
- Refund creation and processing are separate local commands with separate capabilities.

## 3. Existing contracts reused

- `POST /api/v1/orders/:id/cancel`
- `orders.CANCEL`
- `refunds.CREATE`
- `POST /api/v1/payments/refunds/:id/process`
- `refunds.PROCESS`
- Payment/refund number counters
- Payment idempotency for standalone payment/refund commands
- Existing refund and payment state machines
- Existing inventory consumption reversal service
- Existing order status history and audit services

No new endpoint or migration was added.

## 4. Source changes

Backend:

- `server/src/modules/payments/application/order-void-integration.ts`
- `server/src/modules/payments/application/use-cases.ts`
- `server/src/modules/payments/domain/entities.ts`
- `server/src/modules/payments/domain/repositories.ts`
- `server/src/modules/payments/infrastructure/repositories.ts`
- `server/src/modules/orders/application/use-cases.ts`
- `server/src/modules/orders/presentation/controllers.ts`
- `server/src/modules/orders/presentation/routes.ts`
- `server/tests/unit/order-void-payments.test.ts`
- `server/tests/unit/payments.use-cases.test.ts`

Frontend:

- `client/src/app/features/orders/orders.service.ts`
- `client/src/app/features/orders/orders.component.ts`
- `client/src/app/features/orders/orders.component.html`
- `client/src/app/features/orders/orders.component.scss`
- `client/src/app/features/orders/orders.component.spec.ts`

Tests:

- `server/tests/integration/inventory-order-consumption.postgres.runtime.test.ts`
- `server/tests/integration/payments.postgres.runtime.test.ts`
- `server/tests/integration/payments.postgres.concurrency-diagnostics.test.ts`

Documentation:

- `docs/architecture/order-void-payment-contract.md`
- `docs/implementation-reports/PROMPT-064-ORDER-VOID-PAYMENTS-INTEGRATION-FINAL.md`

## 5. Order-void and financial semantics

- Pre-completion cancellation is unchanged and remains `CANCELLED`.
- Completed-order administrative invalidation remains `VOIDED`.
- No canonical payment means `financialDisposition.mode = NOT_APPLICABLE`; the Prompt 063 void still succeeds.
- Captured and partially refunded payments receive a pending refund for only their unreserved remaining amount.
- Pending and processed refunds reserve balance.
- Failed and cancelled refunds do not reserve balance.
- Pending, authorized, failed, cancelled, and already refunded payments are not forced through an invalid transition.
- The original payment remains `CAPTURED` while the manual refund is pending.
- The UI shows payment rows, real refund history, and pending/processed/refundable totals.

## 6. Transaction, idempotency, concurrency, and failure handling

The void transaction locks the order first, then canonical payments and refunds in stable ID order. Pending refund creation, refund audit, inventory reversal, order update, order history, and order audit commit or roll back together.

Repeated or concurrent voids cannot create a second refund or inventory reversal because the order lock serializes the transition and `VOIDED` is terminal. Pending refunds also reserve their amounts, preventing a standalone refund request from over-reserving the captured amount.

Standalone payment/refund idempotency remains namespaced and unchanged. Refund processing locks its canonical payment first, then the refund row, matching the order-void lock order and avoiding an order-void/refund-processing lock cycle. Payment/refund repository reads lock rows when used inside command transactions. A reversal failure rolls back pending refund writes with the rest of the void.

There is no external provider result to roll back or reconcile. Manual processing remains pending until `refunds.PROCESS` is explicitly authorized and invoked.

## 7. Authorization and tenant isolation

- `orders.CANCEL` is always required.
- `refunds.CREATE` is required only when the locked canonical records contain a remaining refundable captured amount.
- The refund capability is re-evaluated from locked canonical payment/refund records in the void transaction, and is required only when a new pending refund will be created. The UI uses the returned refundable balance for the same visibility decision.
- An order-only operator received HTTP 403 and created no refund.
- Restricted and unauthenticated requests received the established denials.
- Cross-outlet and cross-organization requests were denied.
- Forged organization, workspace, restaurant, and outlet contexts were rejected.
- Browser acceptance with Outlet A2 could not access Outlet A1 order/payment/refund data.
- A restricted browser identity reached the permission-required page.

## 8. PostgreSQL runtime and migrations

- Final disposable runtime database: `restaurant_064_runtime_20261013c`.
- PostgreSQL: local disposable runtime.
- Migrations applied: 33.
- Pending migrations: 0.
- New migrations: 0.
- Mocks: disabled for the HTTP business workflow.
- Provider simulation: none; this is the real local/manual contract and not a provider transaction.

The focused PostgreSQL HTTP suite passed **14/14** against a freshly migrated database. It covered recipe snapshot reversal, inventory atomicity, repeated void protection, capability denial (including revoking and restoring the operator's refund grant), tenant isolation, pending refund creation, preserved captured payment state, refund audit evidence, and rollback behavior.

Separate disposable payment lifecycle/concurrency databases were created and removed by their PostgreSQL runtime tests; those suites passed **5/5**.

## 9. Live browser acceptance

The production PWA artifact was served at `http://localhost:4200` with the compiled backend at `http://localhost:3000` and the disposable PostgreSQL database. The prior recorded live click-through completed the void confirmation flow. This verification run rechecked the persisted state through the production UI:

1. Login and canonical Outlet A1 context initialization.
2. Open voided order `R061-1` and display `VOIDED`, its `COMPLETED → VOIDED` history, inventory reversal, captured card payment, and pending manual refund.
3. Reload and confirm the same order/payment/refund evidence remains visible.
4. Login at Outlet A2 and verify the Outlet A1 order is not found and financial data is cleared.
5. Login as a restricted identity and verify the permission-required page.
6. Logout and verify local/session storage and previously displayed financial text are cleared.

The browser emitted disabled-realtime WebSocket 503/504 noise. Synchronous API reads and mutations succeeded and persisted; no realtime behavior is claimed.

## 10. Tests and builds

- Focused backend void/payment tests: **14/14 passed**; route regressions: **4/4 passed**.
- Focused Angular Orders: **5/5 passed**, 0 skipped.
- PostgreSQL HTTP runtime: **14/14 passed**, 0 skipped, including the live refund-capability revocation case.
- PostgreSQL payment lifecycle/concurrency: **5/5 passed**, 0 skipped.
- Full backend: **244 passed**, **163 skipped**, 0 failed; 78 suites passed and 23 suites skipped.
- Full Angular: **115/115 passed**, 0 failed.
- Server TypeScript build: PASS.
- Angular production build: PASS.
- PWA production build: PASS.

Angular emitted existing bundle/style budget warnings. No test was disabled or assertion relaxed.

## 11. Remaining limitations

- No payment provider is integrated.
- No payment method is automatically settled or returned.
- Cash requires a physical return plus explicit refund processing.
- Digital methods require an external/manual action outside this repository plus explicit refund processing.
- `FAILED` is modeled for refunds, but there is no public provider-failure command because there is no provider.
- The existing demo-only Payments UX remains outside this prompt; canonical financial evidence is exposed in the actual Orders detail flow.

## 12. Persisted evidence

Runtime and browser-readback evidence:

- Order `0e525d9b-6e2d-4edf-ba3d-5c5d4ed551d4` / `R061-1`: `VOIDED`.
- Payment `a089201f-eb08-433f-9b13-f5c881b02119`: `CAPTURED`, `20.000000`.
- Refund `bc701450-d056-4dce-ade5-0e7b90c8ac64`: `PENDING`, `20.000000`.
- Inventory reversals: 1.
- `COMPLETED -> VOIDED` history rows: 1.
- Successful `ORDER_VOIDED` audit rows: 1; successful `REFUND_CREATED` audit rows: 1.

Automated runtime acceptance separately recorded one `VOIDED` order, one `CAPTURED` payment, one `PENDING` refund, one inventory reversal, and one refund-created audit without duplicate records.

## 13. Cleanup

The compiled backend and production-artifact HTTP server were stopped. The failed intermediate disposable database and the final `restaurant_064_runtime_20261013c` database were dropped after testing/evidence capture. No production or shared database was used for destructive fixtures.
