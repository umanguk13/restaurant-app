# Inventory and Procurement Integration

## Supported workflow

Procurement remains operator initiated. Creating or approving a purchase order and creating a draft goods receipt do not change Inventory. Posting an approved goods receipt is the point at which accepted quantities enter stock.

The existing `POST /api/v1/procurement/goods-receipts/:id/post` command applies each positive `acceptedQuantity` to the receipt's inventory-item/outlet balance, updates weighted average cost from the receipt unit cost, and creates a `PURCHASE_RECEIPT` movement linked by `referenceType: GOODS_RECEIPT` and `referenceId` to the receipt. Rejected and unaccepted quantities do not enter stock. Batch, lot, expiry, notes, and actor details are copied to the movement where supplied.

Receipt posting also advances purchase-order received quantities/status. The receipt, purchase-order quantities/status, stock balances, stock movements, Procurement idempotency result, and Procurement audit record share the existing Sequelize transaction. A same-key/same-payload post replays the stored result and does not create additional stock movements; changed-payload key reuse is rejected by the existing Procurement idempotency contract.

## Cancellation

Cancelling a posted receipt removes its accepted quantities from on-hand stock and writes `ADJUSTMENT_OUT` movements linked with `referenceType: GOODS_RECEIPT_CANCELLATION`. The same transaction reverses purchase-order received quantities and marks the receipt cancelled. Cancellation fails with a business-rule error if the accepted quantity is no longer available after reservations; it does not silently create negative available stock. Draft receipt cancellation does not affect stock.

## Scope and validation

Goods receipt creation requires the referenced purchase order to belong to the same restaurant and outlet as the receipt. At posting time, the referenced inventory item must still be active, belong to the receipt restaurant, and either be restaurant-wide or assigned to the receipt outlet. Accepted quantity is capped by the remaining purchase-order quantity. Existing outlet-scoped authorization for goods-receipt create/post/cancel remains in force.

Each received line must reconcile exactly: `acceptedQuantity + rejectedQuantity = receivedQuantity`. The application validates this with the existing decimal arithmetic helpers before writing the receipt or any related PO, stock, movement, or audit records. Only the accepted quantity is posted to stock; rejected quantity remains receipt history and does not increase on-hand balance.

The integration uses the existing Inventory `stock_balances` and `stock_movements` repositories and `PURCHASE_RECEIPT`/`ADJUSTMENT_OUT` movement types. It adds no schema, endpoint, movement enum, procurement status, realtime event, automatic purchase order, forecasting, Order/KOT deduction, recipe/BOM, or menu-to-inventory mapping.

## Browser workspace

The active `/procurement` workspace is API-backed. It loads suppliers, purchase orders, goods receipts, inventory items, and units using the selected restaurant/outlet context; clears outlet-scoped data when context changes; and exposes purchase-order create, submit, and approve plus receipt create, post, and cancel actions according to the current capabilities. Backend validation and authorization remain authoritative. Legacy `/suppliers` routes redirect to the supplier section of this workspace.

The receipt form creates a draft for the first outstanding purchase-order line. Additional lines can be received through subsequent receipts. The Inventory workspace reflects posted receipt quantities after its next load. Replenishment remains an explicit operator action; there is no automatic low-stock-to-purchase-order behavior.

## Verification

- The opt-in PostgreSQL HTTP runtime suite passed **8/8 tests** against a newly migrated disposable database. Its Procurement workflow verified weighted-average balances, single movements/audit under concurrent posting, same-key replay, rollback after an injected movement-insert failure, cancellation rejection after stock consumption, successful stock reversal, and authenticated collection scoping despite forged query parameters.
- Live-browser acceptance used the production Angular artifact with API mocks disabled against the compiled API and PostgreSQL. It created a purchase order, submitted and approved it, created and posted a goods receipt, observed the receipt as POSTED, and verified the Inventory balance increase from 1 to 3. Switching to another outlet cleared the prior outlet's Inventory data; sign-out returned to the login page.
- Full backend regression passed **74 suites / 219 tests**; 21 suites / 135 tests were skipped by existing opt-in gates.
- Full Angular suite passed **84/84 tests**.
- Backend TypeScript build, standard client build, and production PWA build passed. Angular builds retain existing bundle-size and POS/online-ordering style-budget warnings.
