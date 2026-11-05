# Inventory Architecture

The backend inventory module lives under `server/src/modules/inventory/` and implements the master-data and stock-ledger slice for categories, units, items, balances, and movements.

## Verified entities

- InventoryCategory
- InventoryUnit
- InventoryItem
- StockBalance
- StockMovement
- InventoryIdempotencyKey

## Ownership model

- InventoryCategory belongs to a restaurant.
- InventoryUnit belongs to a restaurant.
- InventoryItem belongs to a restaurant and may optionally be scoped to a single outlet.
- StockBalance belongs to an inventory item and outlet pair.
- StockMovement belongs to an inventory item and outlet.
- InventoryIdempotencyKey belongs to a restaurant and optional outlet scope.

## Verified rules

- Category codes are unique per restaurant.
- Unit codes are unique per restaurant.
- Item SKUs are unique per restaurant.
- Item thresholds must remain non-negative.
- `minimumStockLevel` cannot exceed `maximumStockLevel` when a maximum is set.
- `reorderLevel` cannot exceed `maximumStockLevel` when a maximum is set.
- Units require a positive conversion factor.
- Unit precision must be non-negative.

## Stock ledger model

- Stock is represented by movement records plus a persisted balance record.
- Opening stock, adjustment, transfer, reserve, release, and consume operations all write ledger movements.
- Balances track on-hand, reserved, available, average cost, last movement time, and version.
- Available stock is derived from on-hand minus reserved.
- Low-stock checks use the item reorder threshold and current available quantity.
- The exposed Inventory API provides no movement edit or delete operation; this describes the API contract, not a database-level immutability guarantee.

## Authorization

The inventory module uses the existing capability-based authorization system with these capability families:

- `inventory.*`
- `inventory-stock.*`
- `inventory-movements.*`

Authorization scopes are resolved from the actual category, unit, item, or stock target being accessed rather than from role names.

## Audit

Verified audit coverage includes:

- `INVENTORY_CATEGORY_CREATED`
- `INVENTORY_CATEGORY_UPDATED`
- `INVENTORY_UNIT_CREATED`
- `INVENTORY_UNIT_UPDATED`
- `INVENTORY_ITEM_CREATED`
- `INVENTORY_ITEM_UPDATED`
- `STOCK_OPENING_CREATED`
- `STOCK_ADJUSTED`
- `STOCK_TRANSFERRED`
- `STOCK_RESERVED`
- `STOCK_RELEASED`
- `STOCK_CONSUMED`

Audit records preserve actor, tenant context, request id, resource type, resource id, and before/after state where applicable.

## Idempotency

- Stock mutation commands accept `Idempotency-Key`.
- Same-key/same-payload retries replay the stored command result.
- Same-key/different-payload retries are rejected.
- Idempotency entries are scoped to restaurant and outlet where applicable.

## Explicit stock consumption

`POST /api/v1/inventory/stock/consume` is an explicit stock command, not an Order or KOT lifecycle hook. It requires `inventory-stock.CONSUME` and a caller-supplied inventory item, outlet, positive quantity, reference type, and reference ID. The backend verifies the item is active, any item-specific outlet matches, and the requested outlet belongs to the item's restaurant.

The command locks/loads the outlet balance in a database transaction, rejects a quantity greater than on-hand stock with `BUSINESS_RULE_VIOLATION` (HTTP 400), updates the balance, creates a `SALE_CONSUMPTION` movement, and records `STOCK_CONSUMED` audit in the same transaction. The movement stores `balanceBefore`, `balanceAfter`, reference fields, and the authenticated actor. Available stock is recomputed from on-hand minus reserved; the command reduces reserved quantity by up to the consumed amount.

The generic reference fields are not foreign keys and are not checked against Orders or KOTs. Inventory has no recipe/BOM mapping, menu-item-to-inventory-item mapping, or Order/KOT consumption trigger. Therefore the command cannot derive stock items or quantities from an Order/KOT, and automatic kitchen consumption is not supported. The current realtime catalog defines low-stock/out-of-stock events only; no inventory-consumed event is emitted.

## API surface

The verified inventory routes are:

- `GET /api/v1/inventory/categories`
- `GET /api/v1/inventory/categories/{id}`
- `POST /api/v1/inventory/categories`
- `PATCH /api/v1/inventory/categories/{id}`
- `GET /api/v1/inventory/units`
- `GET /api/v1/inventory/units/{id}`
- `POST /api/v1/inventory/units`
- `PATCH /api/v1/inventory/units/{id}`
- `GET /api/v1/inventory/items`
- `GET /api/v1/inventory/items/{id}`
- `POST /api/v1/inventory/items`
- `PATCH /api/v1/inventory/items/{id}`
- `GET /api/v1/inventory/stock`
- `GET /api/v1/inventory/stock/{inventoryItemId}`
- `POST /api/v1/inventory/stock/opening`
- `POST /api/v1/inventory/stock/adjust`
- `POST /api/v1/inventory/stock/transfers`
- `POST /api/v1/inventory/stock/reserve`
- `POST /api/v1/inventory/stock/release`
- `POST /api/v1/inventory/stock/consume`
- `GET /api/v1/inventory/movements`
- `GET /api/v1/inventory/movements/{id}`
- `GET /api/v1/inventory/low-stock`

## Known limitations

- Order placement, KOT creation, KOT completion, and KOT-item completion do not invoke stock consumption.
- Source references supplied to explicit consumption are recorded but not validated as owned Order/KOT resources.
- Recipe/BOM and menu-to-inventory mappings do not exist, so ingredient quantities cannot be derived.
- Opt-in PostgreSQL runtime coverage exercises selected Inventory and receipt workflows; it does not establish load or stress guarantees for every operation.
- No stock-count or reconciliation workflow is exposed; corrections currently use explicit stock adjustments.
- Batch and lot numbers and expiry dates are movement metadata, not a separately tracked stock-lot subsystem or batch-depletion strategy.
- Inventory valuation and broader costing policies remain future work.

The active stock and movement-history UI, adjustment controls, supported filters, and receipt traceability are described in [Inventory Stock Operations](./inventory-stock-operations.md).