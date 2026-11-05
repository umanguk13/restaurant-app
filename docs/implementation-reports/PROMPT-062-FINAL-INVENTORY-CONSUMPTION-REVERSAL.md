# Prompt 062 — Inventory Consumption Reversal

## 1. Status

**CONTRACT-LIMITED**

The reusable reversal capability and its PostgreSQL acceptance scenarios pass. The product does not currently allow a completed order to be cancelled or voided, so the required customer-facing cancellation-to-reversal flow cannot be claimed complete.

## 2. Existing Order Cancellation Contract

The Order transition graph permits cancellation from `DRAFT`, `PLACED`, and `CONFIRMED`. `PREPARING` only transitions to `READY`; `READY` only transitions to `COMPLETED`; `COMPLETED` and `CANCELLED` have no outgoing transitions. The existing `POST /orders/:id/cancel` route requires `orders.CANCEL` at the order scope and uses the existing transition use case. An authorized attempt to cancel a completed order returns HTTP 400 with an invalid-transition error. Unauthorized cancellation remains HTTP 403.

No completed-order void/refund route or UI action was added.

## 3. Implementation

- Added an internal transactional `createOrderConsumptionReversal` service. It requires an already-cancelled order and does not change Order status.
- Added immutable reversal header/line persistence and the `SALE_CONSUMPTION_REVERSAL` movement type in migration 032.
- Extended the existing outlet-scoped, read-only consumption-history response and Angular view to display reversal details.
- Added no reversal mutation endpoint, cancellation transition, authorization policy, payment/refund behavior, or new lifecycle.

The runtime fixture simulated `CANCELLED` only inside a test transaction to verify the reusable service. This is not evidence that the product supports cancellation after completion.

## 4. Reversal Ledger

One immutable reversal header is stored per original consumption, linked to the order and consumption with a unique consumption constraint and unique restaurant/idempotency key. Each original consumption line receives one immutable reversal line containing its source-line ID, inventory item, exact quantity, and unit.

## 5. Reversal Movement

The service records a `SALE_CONSUMPTION_REVERSAL` movement for each aggregated inventory item, referencing the reversal ledger. It validates that the original `SALE_CONSUMPTION` movement exists and matches the aggregate quantity in the persisted consumption snapshot. The original sale movement is not edited or deleted.

## 6. Transaction

The caller supplies the transaction that owns the cancellation. The service locks the order and consumption rows, locks stock balances in stable item-ID order, then writes stock changes, reversal ledger/lines, reversal movements, and audit evidence in that same transaction. The test-only cancellation update was included in the transaction for rollback acceptance.

## 7. Idempotency

The unique consumption and restaurant/idempotency constraints, together with the locked prior-reversal check, prevent a second ledger or second stock restoration. A repeated reversal attempt is rejected with a conflict; it does not silently apply stock a second time.

## 8. Concurrency

Two concurrent test-only attempts against the same cancelled order serialize on the order/consumption locks. Exactly one creates a reversal; the other is rejected. The database unique constraints provide an additional duplicate barrier.

## 9. Rollback

A PostgreSQL trigger injected a failure on reversal movement insertion. The transaction rolled back the cancellation simulation, balance changes, reversal header/lines, and audit. The order remained `COMPLETED`; stock values matched their pre-attempt values. A separate migration check confirmed migration 032 refuses rollback while reversal movement data exists. On an empty isolated schema, migration 032 down/up round-tripped successfully.

## 10. Recipe Version Independence

The runtime completed a Burger sale using Recipe v1, activated Recipe v2, then reversed the original v1 sale. Reversal quantities and units came from the persisted v1 consumption lines; current-recipe resolution was not used. A separate completed v2 order was also reversed using its persisted v2 snapshot.

## 11. Multi-Item Reversal

A completed order containing Burger and Pizza produced two persisted Cheese consumption lines. Reversal preserved both source lines while restoring their combined quantity in one Cheese movement (`0.180000`). The remaining ingredients were restored by item. Reserved quantity remained unchanged and available quantity was recomputed from on-hand minus reserved.

## 12. Authorization

No reversal HTTP mutation route exists. Existing `orders.CANCEL` authorization was exercised: an unauthorized operator received HTTP 403, while an authorized operator attempting cancellation after completion received HTTP 400 because the lifecycle rejects that transition. The internal service additionally rejects actor context whose organization/workspace/restaurant/outlet does not match the order.

The existing consumption-history read remains protected by `inventory-movements.READ` at outlet scope.

## 13. Tenant Isolation

Runtime acceptance verified that A2 and a separate tenant could not cancel/read A1's order or consumption history. Direct service calls with mismatched A2 or foreign-tenant actor scope were rejected before any reversal write; their test cancellation updates rolled back. History is selected using authenticated outlet context rather than a client-supplied outlet.

## 14. Browser Acceptance

Production Angular and PWA artifacts built successfully, but the browser cancellation/reversal flow was not run or claimed. The existing UI and Order API do not permit cancellation after `COMPLETED`. Testing the UI flow would require inventing the prohibited lifecycle behavior. The API-level lifecycle and authorization outcomes were verified against PostgreSQL instead.

## 15. PostgreSQL Runtime

- Database: `restaurant_062_runtime_20261102` (fresh disposable database)
- PostgreSQL: 18.6 on Windows x86_64
- Migrations: 32 applied; 0 pending
- Backend: compiled with `npm run server:build`
- Frontend/PWA: production Angular and PWA builds completed
- PWA artifact: `dist/client/browser/ngsw.json` present
- Mocks: disabled; runtime used a real PostgreSQL database and authenticated API requests
- Focused runtime result: 1 suite passed, 13 tests passed, 0 failed, 0 skipped

Direct database evidence after acceptance:

- Reversal headers: 3
- Reversal lines: 11
- Reversal stock movements: 10
- Original `SALE_CONSUMPTION` movements for the reversed orders: 10
- Reversal audit records: 3

## 16. Regression

- `npm run server:test -- --runInBand`: 77 suites passed, 23 suites skipped; 237 tests passed, 162 skipped, 0 failed.
- Focused Prompt 062 PostgreSQL runtime suite: 13 passed, 0 skipped, 0 failed.
- Full Angular suite (`npm run test -- --watch=false --browsers=ChromeHeadless`): 112 passed, 0 failed, 0 skipped.
- Focused Inventory service suite: 7 passed, 0 failed.

Skipped backend suites/tests are the repository's opt-in runtime suites when run without their runtime-enabling environment variables. The Prompt 062 consumption/reversal runtime suite was separately enabled and run against the fresh database.

## 17. Build Results

| Build | Result |
|---|---|
| `npm run server:build` | PASS |
| `npm run build:client` | PASS |
| `npm run build:client:pwa` | PASS |

Angular builds emitted bundle and component stylesheet budget warnings; they did not fail the builds.

## 18. Acceptance Matrix

| Acceptance | Result | Evidence |
|---|---|---|
| Existing cancellation contract identified | PASS | Transition graph and completed-order HTTP response |
| Existing Order lifecycle preserved | PASS | No production status or route changes |
| Successful full reversal | PASS | 3 test-only cancelled-order reversal records |
| Exact quantity restoration | PASS | Per-line persisted quantity checks |
| Original consumption immutable | PASS | PostgreSQL update rejected by immutability trigger |
| Recipe v1 snapshot reversal | PASS | v1 reversal after v2 activation |
| Recipe v2 snapshot reversal | PASS | v2 order reversal from stored consumption |
| Multi-item reversal | PASS | Two Cheese source lines preserved; one aggregate movement |
| Double reversal protection | PASS | Repeat attempt conflict; no duplicate ledger |
| Idempotency | PASS | Unique key/consumption constraints and no second stock effect |
| Concurrency | PASS | One concurrent attempt succeeds; one is rejected |
| Rollback | PASS | Injected movement failure rolls back all writes and synthetic cancellation |
| `SALE_CONSUMPTION` remains | PASS | 10 original movements remain for reversed orders |
| Reversal movement | PASS | 10 recorded reversal movements |
| Audit | PASS | 3 reversal audit records |
| Consumption history | PASS | Authorized API response and UI representation include reversal |
| A1/A2 isolation | PASS | A2 cannot see A1 consumption/reversal history |
| Cross-tenant isolation | PASS | Foreign tenant history is empty; direct scope mismatch rejected |
| Unauthorized cancellation | PASS | Existing route returns HTTP 403 |
| Browser cancellation | CONTRACT-LIMITED | Completed-order cancellation is not a supported transition |
| Browser recipe-version reversal | CONTRACT-LIMITED | Requires unsupported completed-order cancellation |
| Browser double cancellation | CONTRACT-LIMITED | Requires unsupported completed-order cancellation |
| Regression | PASS | Backend and Angular results above |
| Server build | PASS | Compiled backend |
| Client build | PASS | Angular build |
| PWA build | PASS | Production PWA build |

## 19. Contract Limitations

The actual Order lifecycle has no `COMPLETED -> CANCELLED` transition and no completed-order void/refund contract. Therefore the browser success flow, browser recipe-version cancellation flow, and browser double-cancel flow cannot be satisfied without adding behavior prohibited by Prompt 062. The service tests deliberately simulate an already-cancelled state only to validate the reusable inventory reversal transaction.

## 20. Remaining Blockers

The product needs an explicitly approved Order contract that permits cancellation/void after completion before the end-to-end browser cancellation-to-reversal acceptance can be performed. No Order lifecycle change is included in this implementation.

## 21. Final Status

**CONTRACT-LIMITED**

The backend reversal capability, immutable ledger, history visibility, PostgreSQL acceptance, regression suites, and required builds pass. Prompt 062 is not marked COMPLETE because the current Order contract cannot initiate a completed-order reversal through the product UI/API. No Prompt 063 work was started.
