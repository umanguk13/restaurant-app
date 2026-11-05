# Prompt 065 - Payments Workspace Integration

## 1. Final status

**COMPLETE**

The active Payments workspace now reads canonical payment and refund data from the API. It supports paginated lists, filters, payment/refund details, related refunds, and payment status history. Manual refund processing is capability-gated, explicitly confirmed, and clearly described as a local record rather than provider-confirmed settlement.

## 2. Contract audit and implementation

The contract audit is documented in `docs/architecture/payments-workspace-contract.md`.

- Reused the existing list, detail, history, and refund-processing endpoints; no new API route or migration was needed.
- Matched UI/API handling to the actual response shapes: paginated collections, direct detail resources, and raw payment-history arrays.
- Bound collection queries to the authenticated restaurant and selected outlet; client-supplied tenant filters cannot widen the authorized scope.
- Enforced selected-context checks for payment and refund details and kept deterministic pagination ordering.
- Corrected refund-list route precedence so `/payments/refunds` is handled before the parameterized `/payments/:id` route.
- Refund processing now appends a payment status-history transition in the same transaction as the refund/payment updates and audit event.
- The active route no longer uses the old demo Payments service or fixtures; those unused demo files remain in the repository.

## 3. User-facing behavior

- Payments and refunds have API-backed lists with search, status/method filters where supported, and server pagination.
- Payment details show canonical amounts, method, associated refunds, and payment status history.
- Refund details load the associated payment only when the operator also has payment-read permission.
- The processing control is hidden unless `refunds.PROCESS` is effective. The operator must confirm once; duplicate submission is guarded, and a 403 refreshes capabilities without retrying the mutation.
- `PENDING` is not represented as returned funds. `PROCESSED` is explicitly described as a local/manual record, with no provider call or monetary-return claim.
- Order financial evidence links to canonical payment/refund details.

## 4. Changed surfaces

Backend:

- `server/src/modules/payments/presentation/controllers.ts`
- `server/src/modules/payments/presentation/routes.ts`
- `server/src/modules/payments/infrastructure/repositories.ts`
- `server/src/modules/payments/application/use-cases.ts`
- `server/src/infrastructure/openapi/payments.openapi.ts`
- `server/tests/integration/payments.postgres.runtime.test.ts`
- `server/tests/unit/openapi.payments.test.ts`

Frontend:

- `client/src/app/core/api/api-client.service.ts`
- `client/src/app/features/payments/payments-api.service.ts`
- `client/src/app/features/payments/payments-ux.component.ts`
- `client/src/app/features/payments/payments-ux.component.html`
- `client/src/app/features/payments/payments-ux.component.scss`
- `client/src/app/features/payments/payments-api.service.spec.ts`
- `client/src/app/features/payments/payments-ux.component.spec.ts`
- `client/src/app/app.routes.ts`
- `client/src/app/features/orders/orders.component.html`

Documentation:

- `docs/architecture/payments-workspace-contract.md`
- `docs/implementation-reports/PROMPT-065-PAYMENTS-WORKSPACE-INTEGRATION-FINAL.md`

## 5. Authorization, isolation, and state safety

- Payment lists/details/history require `payments.READ`; refund lists/details require `refunds.READ`; processing requires `refunds.PROCESS`.
- Runtime coverage confirmed missing and revoked process grants return 403, and the process command is not retried after denial.
- Restaurant and outlet context override untrusted collection filters. Selected-outlet detail access is checked against the persisted resource.
- The UI clears financial state at logout and context changes and ignores stale responses from earlier contexts.
- Refund processing records payment status-history transitions (`CAPTURED → PARTIALLY_REFUNDED` or `PARTIALLY_REFUNDED → REFUNDED`) atomically with the refund/payment update.
- No provider integration, gateway settlement, reconciliation, or external confirmation is claimed.

## 6. PostgreSQL runtime acceptance

The disposable database `restaurant_065_void_runtime_20261013a` was used for migrated PostgreSQL runtime and browser acceptance. It had 33 migrations applied and no new migration was added.

- Payments runtime suite: **4/4 passed** after the status-history correction.
- Order-void/inventory-consumption runtime suite: **14/14 passed** against the same disposable database after the correction.
- Runtime checks covered API list/detail/history shapes, pagination, payment/refund processing, idempotency, authorization and grant revocation, forged tenant filters, selected-outlet isolation, and order-void/refund inventory integration.
- The database was dropped after acceptance, and its absence was verified.

## 7. Production-artifact browser acceptance

The production PWA artifact was served locally with the compiled backend connected to the disposable PostgreSQL database.

1. Signed in as an operator with restaurant-scoped payment/refund read and refund-process grants; loaded payment/refund lists and details.
2. Opened a pending refund, confirmed the manual-processing dialog, and recorded processing once.
3. Reloaded the refund detail and verified persisted `PROCESSED` state and timestamp, the updated `REFUNDED` payment state, and the explicit no-provider-confirmation message.
4. Opened payment detail and verified the associated refund and persisted `CAPTURED → REFUNDED` payment-history row.
5. Switched to Outlet A2: the Outlet A1 refund detail was denied and the A2 refund list showed no records.
6. Signed in as `RestrictedOperator`; the app and direct Payments route remained on the permission-required page.
7. Signed out while payment details were displayed; the app returned to the sign-in screen and no financial detail remained visible.

Realtime was disabled for this synchronous acceptance run; the browser emitted disabled-WebSocket 503 noise. No realtime or provider behavior is claimed.

## 8. Tests and builds

- Full backend Jest suite: **244 passed**, **163 skipped**, 0 failed; 78 suites passed and 23 suites skipped.
- Payments PostgreSQL runtime suite: **4 passed**, 0 skipped.
- Order-void/inventory PostgreSQL runtime suite: **14 passed**, 0 skipped.
- Full Angular test suite: **124 passed**, 0 failed.
- Backend TypeScript build: **PASS**.
- Production PWA build: **PASS**. Existing initial-bundle and unrelated component-style budget warnings remain.

## 9. Cleanup and limitations

Temporary backend and PWA servers were stopped. The disposable PostgreSQL database and its browser-acceptance fixtures were removed; a catalog query confirmed the database was absent.

Refund processing remains an authorized local/manual operation. Digital or cash returns must be handled outside the application before the operator records the manual processing step. The application does not call a payment provider or verify that funds reached a customer.
