# Prompt 058-R2 — Procurement Browser and Inventory Acceptance Closure

## 1. Status

**PARTIAL**

The live browser exercised the core Procurement receipt, Inventory movement, cancellation, pagination, tenant-isolation, and authorization flows against a compiled API, a production-built client, and PostgreSQL with mocks disabled. Acceptance remains partial because cancellation did not restore the expected weighted average cost; the rejected cancellation was not audited; capability-dependent UI controls remained visible after a capability revocation; and some browser verification criteria were not completed.

## 2. Objective and Scope

Close the remaining Prompt 058-R browser acceptance gaps using existing behavior and authorization. No R2 application code, authorization policy, Procurement feature, or Inventory feature was changed. The prior Prompt 058-R report was not overwritten.

## 3. Runtime Setup

- Fresh runtime database: `restaurant_058r2_runtime_20261006_1046`
- PostgreSQL: localhost, port 5432.
- Compiled API: `http://localhost:3000`
- Production-built Angular client: `http://localhost:4300`
- Client API mocks were disabled.
- Health and readiness endpoints returned HTTP 200 during runtime verification.

## 4. Migrations

The fresh database had 28 applied migrations. The database was dropped at closeout and verified absent.

## 5. Authorization Fixture

The existing `USER_A1_PROCUREMENT` identity (`user.a1.procurement@example.com`) used its existing A1 Procurement Operator assignment and Restaurant A read-only assignment. The operator assignment provided the PO, receipt, and stock-mutation capabilities needed for the authorized A1 workflow. No roles or policies were weakened or changed.

## 6. Browser Access and Context

The authorized A1 account logged in and selected A1. Procurement and Inventory browser workflows were used. A2 and B1 contexts were exercised for isolation checks. A restricted identity's direct API requests were denied, but an explicit restricted-user browser route-denial check was not completed: its login landed at `/context-error` during unauthorized capability loading.

## 7. Purchase Order Workflow

Two A1 Rice orders were created, submitted, and approved in the browser:

| Purchase Order | ID | Quantity | Unit cost |
|---|---|---:|---:|
| PO-000001 | `e4f78f13-fcc9-4754-92d0-ef187b034edd` | 5 | 10.00 |
| PO-000002 | `098207fa-827b-4a7a-880f-3081a91c3ffa` | 5 | 2.00 |

The first order was received. The second order was returned to APPROVED after its receipt was cancelled.

## 8. Goods Receipt Posting

Both receipts were created and posted through the real browser UI:

| Goods Receipt | ID | Purchase Order | Accepted quantity | Unit cost |
|---|---|---|---:|---:|
| GRN-000001 | `c8a9dccf-0877-469e-b579-bc1e396a7107` | PO-000001 | 5 | 10.00 |
| GRN-000002 | `39f7bd0c-0fce-4b1c-befd-4a65618fbf8d` | PO-000002 | 5 | 2.00 |

GRN-000001 remained posted; GRN-000002 was subsequently cancelled.

## 9. Receipt Cost Progression

The browser showed A1 Rice progressing from 10 units at average cost 4.00, to 15 at 6.00 after the first receipt, and 20 at 5.00 after the second receipt.

## 10. Cancellation and Reversal

After the second receipt, 16 units were consumed, leaving 4. Cancellation was rejected because the accepted receipt quantity was no longer available. After restoring 16 units, cancellation succeeded.

The successful cancellation created an `ADJUSTMENT_OUT` reversal movement referencing `GOODS_RECEIPT_CANCELLATION`; the original purchase-receipt movement remained. PostgreSQL showed GRN-000002 cancelled. The rejected attempt did not create a cancellation audit row.

## 11. Cost Reconciliation Finding

Cancellation did not recalculate the average cost. After pagination-related adjustment movements and cancellation, the persisted A1 Rice balance was 15 on hand, 0 reserved, 15 available, with average cost **5.973054**, not 6.00. Do not treat final weighted-average cost reconciliation as passed. The induced pagination movements also affected cost; the 5.00 average shown after the second receipt is the verified pre-pagination value, not the final persisted value.

## 12. Movement Traceability

The browser displayed the purchase receipt movements and their receipt references, quantity, cost, balances, actor, outlet, and timestamp. Filtering by `PURCHASE_RECEIPT` exposed movement details and the goods-receipt deep link. The original receipt movements were retained after cancellation.

## 13. Movement Pagination

The existing page size remained 100. The authorized test generated 110 additional adjustment movements through the real Inventory API. The browser showed 120 movements total: 100 on page 1 and 20 on page 2. Page IDs did not overlap; ordering was descending; Previous returned to page 1. The Rice item filter also produced two pages with distinct IDs and filter state was retained across pagination.

## 14. A1/A2 and B1 Isolation

Switching from A1 to A2 showed only A2 inventory (`RICE-A2`); A1 Procurement data disappeared. A separately authenticated B1 user saw only B1 inventory (`RICE-B1`). A positive A2 Procurement receipt-list read was not established.

## 15. Forged Tenant Context

Requests authenticated as A1 but forged with B1 organization/workspace/restaurant/outlet headers returned HTTP 403 for Inventory, movement, and Procurement reads. An inconsistent A context also returned HTTP 403.

## 16. Capability Authorization

Direct Inventory and Procurement calls from the restricted identity returned HTTP 403. Temporarily revoking the A1 operator assignment caused a direct stock-adjust request to return HTTP 403; the assignment was restored afterward.

The Inventory UI continued to display stock-mutation controls during the revocation, although the backend rejected the request. The restricted user's browser route denial was not independently verified. No authorization policy was changed.

## 17. Idempotency

Replaying PO-000001 creation with its original idempotency key returned the same PO ID; using that key with a changed quantity returned HTTP 409 `RESOURCE_CONFLICT`. Replaying the GRN-000002 posting request with its original key returned the same receipt without duplicating it. The cached PO replay representation was DRAFT although the current PO state was RECEIVED; no duplicate PO or movement was created.

## 18. PostgreSQL Reconciliation

The runtime database was inspected for the 28 migrations and persisted Purchase Order, Goods Receipt, movement, audit, and idempotency records. The second receipt's cancellation reversal and the final Rice balance/cost were verified. Final cost reconciliation did not pass, as detailed in Section 11. The disposable database was subsequently removed.

## 19. Regression Results

- `npm run server:test`: 74 suites passed, 21 skipped; 219 tests passed, 138 skipped.
- `npm test -- --watch=false`: 91/91 passed.
- Dedicated Inventory PostgreSQL runtime suite: 17/17 passed earlier against this R2 database; it was not rerun during the final regression batch.

## 20. Build Results

- `npm run server:build`: passed.
- `npm run build:client`: passed.
- `npm run build:client:pwa`: passed.

Client builds reported existing bundle/style budget warnings. The initial bundle was 893.04 kB against a 500 kB budget; Inventory, POS, and Online Ordering styles also exceeded their 5 kB budgets. Realtime WebSocket warnings occurred with realtime disabled.

## 21. Logout and Cleanup

The A1 and B1 browser identities were logged out. Session storage was cleared and a protected API request after logout returned HTTP 401. The compiled API and static client were stopped; ports 3000 and 4300 were verified closed. The specific disposable database was dropped and verified absent. Logout state beyond the checked session storage and protected API response was not asserted.

## 22. Remaining Blockers and Readiness

**Not ready to claim COMPLETE or proceed to Prompt 059.** Remaining acceptance gaps:

1. Receipt cancellation leaves an incorrect weighted average cost; final observed A1 Rice cost was 5.973054 rather than 6.00.
2. The rejected cancellation attempt has no cancellation audit row.
3. Mutation controls remained visible after capability revocation, despite correct backend denial.
4. Restricted-user browser route denial and a positive A2 Procurement read were not verified.
5. The dedicated Inventory PostgreSQL runtime suite was not rerun in the final regression batch.

These findings are reported without making out-of-scope application or authorization changes.
