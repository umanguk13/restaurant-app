# Inventory Stock Operations

## Active workspace

The `/inventory` workspace uses the Inventory API and the selected restaurant/outlet context. It displays the persisted on-hand, reserved, available, and average unit cost values from stock balances. Operational stock status is based on available quantity and the item's reorder level; the UI does not estimate a total inventory valuation.

The stock view supports item search, category and availability-status filters, item details, and explicit operator stock consumption. Consumption is a manual Inventory operation. It is not triggered by Orders or KOTs.

## Adjustments

Operators with the required Inventory capability can post an inbound or outbound stock adjustment. The form accepts a positive quantity, direction, required reason, and optional notes, unit cost for additions, batch number, lot number, and expiry date. Commands use the existing idempotency header and backend validation. A successful adjustment reloads balances and movement history from the API; failures are surfaced without presenting stale stock as refreshed.

Inbound adjustments with a unit cost blend the incoming value into the existing moving weighted-average cost. Outbound adjustments and consumption preserve the current average cost and remove available quantity only; neither can consume reserved stock. Transfers likewise preserve reserved availability, and destination transfer balances use weighted average cost.

### Cost precision and receipt cancellation

Inventory quantities, unit costs, average costs, and movement costs are PostgreSQL `NUMERIC(18,6)` values. Sequelize returns these decimals as strings; application calculations use decimal-string parsing and scaled `bigint` arithmetic at six places, not JavaScript floating-point arithmetic. Intermediate multiplication, division, and weighted-average calculations truncate to six decimal places, matching the stored scale.

Opening stock and inbound adjustments with a supplied unit cost use the moving weighted-average formula:

`new average = (old quantity × old average + incoming quantity × incoming unit cost) ÷ new quantity`

Posting an accepted Goods Receipt uses the same formula. A posted-receipt cancellation removes the receipt's accepted quantity and original receipt value, then recalculates the remaining average:

`remaining average = (quantity before × average before − accepted quantity × original receipt unit cost) ÷ quantity after`

If the cancellation leaves zero stock, the average cost becomes zero. The stock-balance row is locked and the receipt, purchase-order quantities, balance, reversal movement, and successful cancellation audit update in the existing transaction. A cancellation is rejected when available stock after reservations is less than the accepted receipt quantity; transaction rollback leaves the receipt and stock unchanged and does not create a reversal movement.

The cancelled receipt's original `PURCHASE_RECEIPT` movement remains. Its reversal is an `ADJUSTMENT_OUT` movement with reference type `GOODS_RECEIPT_CANCELLATION` and the original receipt's unit and total cost.

The Prompt 058-R2 value `5.973054` is not the weighted average expected immediately after reversing the second receipt. From 20 units at 5.00, removing 5 units originally received at 2.00 should leave 15 at 6.00. If cancellation incorrectly leaves the average at 5.00, each later 1-unit inbound adjustment at 6.00 followed by a 1-unit outbound adjustment changes the average according to `average[n] = truncate6((15 * average[n - 1] + 6) / 16)`. Starting at 5.000000, 56 such pairs produce 5.973054; 55 produce 5.971258. R2 reports 110 pagination adjustment movements (55 pairs if every movement was one side of such a pair) but records 5.973054. Since its disposable database was dropped and the R2 summary does not retain the complete movement ledger, that count/value mismatch cannot be resolved as a historical fact. R3's PostgreSQL regression repeats the sequence after the correct cancellation and confirms the balance remains at 6.000000.

### Capability controls

Inventory mutation forms are shown only while the current backend-loaded capability set grants `inventory-stock:CONSUME` or `inventory-stock:ADJUST` at the selected outlet. The Inventory Refresh action explicitly reloads capabilities; a backend 403 also triggers a capability refresh. A missing, expired, revoked, or failed capability load hides the mutation forms. This is UX only: the API remains authoritative and enforces capabilities on every mutation.

## Movement history and receipt traceability

The movement-history view reads `GET /api/v1/inventory/movements`, sorts newest first, and displays 100 records per page. Next/Previous page requests retain the applied filters; applying changed filters starts at page 1. Filters are item, movement type, reference type and ID, date range, batch, lot, and actor. Restaurant and outlet scope are taken from authenticated application context by the API rather than trusted from caller-supplied query parameters.

Movement details include quantity and before/after balances, costs, reason, references, batch/lot/expiry metadata, actor, outlet, timestamp, and notes. A movement links to Procurement only when its reference type is exactly `GOODS_RECEIPT` and it has a reference ID; the destination opens the corresponding goods receipt. The movement detail API enforces that the movement belongs to the active restaurant and outlet context.

Posted goods receipts produce `PURCHASE_RECEIPT` movements linked with `referenceType: GOODS_RECEIPT` and the actual goods-receipt ID. Receipt posting and its stock effects follow the existing transactional Procurement workflow documented in [Inventory and Procurement Integration](./inventory-procurement-integration.md).

## Tenant isolation and rejected-command audits

The API scopes stock and movement collections and details to the authenticated restaurant/outlet context. Caller-supplied tenant IDs and filters do not widen that scope; inconsistent or foreign authorization context is rejected. Frontend context changes clear old inventory data before loading the new context.

Inventory and Procurement mutation audit records describe successful state changes and are written in the same transaction as those changes. A rejected cancellation caused by insufficient available stock is a business-rule rejection, not an authorization denial, and does not create a cancellation audit row under the current domain mutation audit behavior. Authorization middleware separately records denied capability checks.

## Scope and limitations

- The API exposes no stock-count/reconciliation command or workflow. Use an explicit adjustment to record a correction.
- Batch, lot, and expiry are movement metadata. There is no separate lot-balance subsystem, batch depletion strategy, or expiry-management workflow.
- The exposed API has no movement edit/delete operation. This does not claim database-level immutability.
- Total inventory valuation is not shown because the balance API provides average unit cost, not an authoritative total valuation.
- Order/KOT lifecycle events do not automatically consume stock; recipe/BOM and menu-to-inventory mappings are outside scope.

## Verification

Prompt 058's PostgreSQL acceptance and regression/build results are recorded in [the Prompt 058 final report](../../PROMPT-058-INVENTORY-STOCK-OPERATIONS-FINAL.md).
