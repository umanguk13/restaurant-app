# Prompt 058-R3 — Inventory Cost and Capability Acceptance

## 1. Status

**PARTIAL**

The R3 PostgreSQL costing and cancellation-audit scenario passed. Focused capability-refresh tests passed; live browser verification confirmed that a restricted user is denied at `/forbidden`, and the backend rejects a stock adjustment after capability revocation. The Inventory UI now hides mutation controls after the revoked grants are refreshed.

This is not a complete acceptance: a positive A2 Procurement read and a full browser Procurement workflow were not verified in R3. R3 also did not independently repeat every A1/A2/B1 isolation and forged-context scenario. Historical R2 evidence is identified separately below and is not represented as a new R3 check.

## 2. Objective and Scope

Investigate the reported inventory-cost discrepancy, verify failed-cancellation audit behavior and capability revocation, close the applicable browser/PostgreSQL gaps, and document the results. Changes were limited to the acceptance defects and their regression coverage. Prompt 059 was not started, and no unrelated features or backend permissions were added.

## 3. Runtime Setup

- Disposable PostgreSQL database: `restaurant_058r3_runtime_20261006_1405`
- Compiled API: `http://localhost:3000`
- Production-built Angular client: `http://localhost:4300`
- Client API mocks were disabled for browser acceptance.
- PostgreSQL tests ran against the disposable database. Runtime services were stopped during closeout.

## 4. Migrations

The fresh R3 runtime database was migrated before acceptance tests. The runtime setup used the repository's migration process; no migration or schema change was introduced by this work. The disposable database was dropped and verified absent during closeout.

## 5. Authorization Fixture

Acceptance used the existing authorized Inventory/Procurement test identity and a restricted identity. The existing role assignment was temporarily revoked to exercise capability refresh and backend enforcement, then restored. No role or permission policy was broadened.

## 6. Browser Access and Context

The authorized browser session reached the production-built application and inspected Inventory, including the final average cost and movement history. A restricted authenticated identity with no effective assignments was redirected to `/forbidden` after the empty-context handling fix. The complete Procurement browser workflow was not replayed in R3.

## 7. Purchase Order Workflow

No new purchase order was created through the browser in R3. The R3 cost and cancellation progression was exercised by the PostgreSQL integration acceptance scenario. The R2 browser report contains earlier PO workflow evidence; that evidence was not repeated and is not counted as an R3 result.

## 8. Goods Receipt Posting

The PostgreSQL scenario exercised receipt posting and cancellation against real persisted inventory state. It posted receipts of 5 units at 10.00 and 5 units at 2.00, retaining their original receipt movements. R3 did not repeat the end-to-end browser receipt-creation workflow.

## 9. Receipt Cost Progression

The persisted stock progression was:

| Operation | On hand | Average unit cost |
|---|---:|---:|
| Opening balance | 10 | 4.00 |
| Post receipt: 5 at 10.00 | 15 | 6.00 |
| Post receipt: 5 at 2.00 | 20 | 5.00 |
| Consume 16 | 4 | 5.00 |

The test restored the consumed quantity before successful cancellation, allowing the cancellation valuation to be checked independently of the rejected attempt.

## 10. Cancellation and Reversal

Cancellation was first rejected because available stock was below the accepted receipt quantity. The rejection left inventory and the receipt unchanged, created no reversal movement, and created no `GOODS_RECEIPT_CANCELLED` success-audit row.

After restoring stock, cancellation succeeded. The system retained the original `PURCHASE_RECEIPT` movement and created the expected `ADJUSTMENT_OUT` reversal referencing `GOODS_RECEIPT_CANCELLATION`.

## 11. Cost Reconciliation Finding

The cancellation recalculated the weighted average using the accepted receipt's original value. Removing the 5 units received at 2.00 from the 20-unit balance at 5.00 produced 15 units at **6.000000**, as expected. The R3 final value therefore resolves the R2 observed-cost discrepancy for the tested sequence.

R2 reported 5.973054 after 110 adjustment movements. The historical ledger was no longer available for independent reconciliation. As documented in the inventory-costing notes, 56 one-unit inbound/outbound pairs starting from 15 units at 5.00 can produce 5.973054, while 55 pairs produce 5.971258; R2's reported movement count and value do not establish which history occurred. R3's fresh PostgreSQL scenario verifies the cancellation result and final 6.000000 value, not the missing R2 ledger.

## 12. Movement Traceability

PostgreSQL verification confirmed that receipt movements were retained and that the successful cancellation reversal had the expected movement type and cancellation reference. The browser-visible Inventory history exposed movement pagination and receipt-cost state. A new full browser trace through Procurement receipt details was not performed in R3.

## 13. Movement Pagination

The production browser displayed 118 Inventory movements across two pages, confirming that history pagination was reachable with the R3 data. The earlier R2 run exercised a 120-movement history with distinct IDs across pages; that broader page-order/filter acceptance was not repeated in R3.

## 14. A1/A2 and B1 Isolation

R3 did not independently repeat the full cross-tenant isolation matrix. R2 previously observed A1/A2 Inventory separation and a B1 user's scoped Inventory data. A positive A2 Procurement list/read was not established in either the R3 browser run or the evidence carried forward here.

## 15. Forged Tenant Context

R3 did not repeat forged organization/workspace/restaurant/outlet-header requests. R2 recorded HTTP 403 responses for A1-authenticated requests forged with foreign or inconsistent tenant context. This is historical evidence, not a new R3 verification.

## 16. Capability Authorization

The frontend now refreshes capability state after a backend 403 and hides Inventory mutation controls when refreshed grants no longer include the required capability. Focused Angular coverage verifies immediate invalidation on explicit refresh and the hidden controls after revocation.

In live acceptance, a valid stock-adjustment request after revoking the test role's Inventory mutation grants returned HTTP 403. The restricted identity was redirected to `/forbidden`. Backend authorization remained authoritative; no backend permission policy was weakened or changed.

## 17. Idempotency

Idempotency replay and conflict behavior were not re-exercised in R3. R2 previously recorded successful PO and receipt replay without duplicate persisted mutations, and a changed payload with the same PO idempotency key returned HTTP 409. Treat these as historical R2 results only.

## 18. PostgreSQL Reconciliation

The fresh PostgreSQL scenario verified the final persisted balance at **15.000000 on hand, 0 reserved, 15.000000 available, and 6.000000 average unit cost**, with 118 movements. It also confirmed retained original receipt movements, one successful cancellation audit, and no success-audit row for the rejected cancellation.

The disposable database `restaurant_058r3_runtime_20261006_1405` was dropped and verified absent.

## 19. Regression Results

- Backend suite: 74 suites passed, 21 skipped; 220 tests passed, 139 skipped.
- Angular suite: 98/98 tests passed.
- Inventory PostgreSQL runtime suite: 17/17 passed.
- Focused PostgreSQL costing/cancellation-audit acceptance: 1 passed; 8 tests skipped by the focused test-name filter.
- Focused capability, context, and Inventory tests: 18 passed.

The skipped tests reflect suite configuration and focused-name filtering; they are not counted as passes.

## 20. Build Results

- Backend build: passed.
- Client build: passed.
- Production/PWA client build: passed.

Builds emitted existing bundle/style budget warnings. No build failure was observed.

## 21. Logout and Cleanup

The restricted browser session's refresh token was rotated and logout returned HTTP 200. The compiled API process and production static-client process used for acceptance were stopped. Ports 3000 and 4300 were verified closed. The named disposable PostgreSQL database was dropped and its absence verified. No other database was targeted.

## 22. Remaining Blockers and Readiness

**Do not claim COMPLETE or proceed to Prompt 059 based on this R3 run.** The following acceptance evidence remains outstanding:

1. Verify a positive A2 Procurement read in an authorized browser session.
2. Replay the complete authorized Procurement PO/receipt/cancellation workflow in the browser.
3. Repeat the required A1/A2/B1 isolation and forged-context checks as part of the R3 acceptance run, rather than relying on historical R2 results.
4. Repeat the full movement-pagination filtering/order checks if they remain required by the acceptance matrix.

R3 closes the investigated cancellation-costing and rejected-cancellation-audit findings and verifies capability revocation behavior, but the outstanding acceptance coverage keeps the overall result **PARTIAL**.
