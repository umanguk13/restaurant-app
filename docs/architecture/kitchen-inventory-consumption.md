# Kitchen and Inventory Consumption Boundary

## Current contract

The contract is **explicit operator inventory consumption** through the existing `POST /api/v1/inventory/stock/consume` operation. It requires the outlet-scoped `inventory-stock.CONSUME` capability and accepts an inventory item, quantity, outlet, and optional manual traceability metadata. A positive quantity is required; stock is read and validated by the backend, not supplied by the client.

Consumption records a `SALE_CONSUMPTION` movement in `stock_movements`, updates the item/outlet `stock_balances` row, stores an optional idempotency result, and writes `STOCK_CONSUMED` audit data inside one Sequelize transaction. A request exceeding on-hand stock returns `BUSINESS_RULE_VIOLATION`/HTTP 400 without a successful movement, balance update, or success audit. Same-key/same-payload requests replay the stored result; reuse with a different payload returns `RESOURCE_CONFLICT`/HTTP 409.

## Source reference semantics

`referenceType` is optional but, when present, must be `MANUAL`. `referenceId` is optional free-form metadata (up to 120 characters). The backend stores a missing source type as `MANUAL` and a missing identifier as `null`.

These fields are not foreign keys. An operator-supplied string is traceability only; it does not establish or validate an Order, KOT, or other business relationship. `ORDER` and `KOT` source types are deliberately not accepted because their source ownership is not validated by the current architecture.

## Authorization and tenant isolation

The consume route uses the existing `inventory-stock.CONSUME` capability at outlet scope. The route resolves the target outlet for authorization, rather than authorizing a restaurant-wide item without considering where the operation is requested. The use case resolves the inventory item from the database, rejects inactive items, verifies that the outlet belongs to the item's restaurant, and enforces an outlet-restricted item's assigned outlet.

The authenticated restaurant and outlet context is checked again by the use case when present. A request to consume at an outlet different from the authenticated outlet context is denied. Authentication validates organization/workspace/restaurant/outlet header hierarchy against the authenticated organization; capability checks enforce access to the resolved target scope. Client-supplied ownership fields or stock balances are not used to establish ownership or current quantity.

## Idempotency

`Idempotency-Key` is optional and limited to 1–120 non-whitespace characters. When supplied, the key is scoped by restaurant and outlet. The backend hashes the request payload, replays a prior response for the same key and payload, and rejects a different payload with HTTP 409. The idempotency record and response are part of the stock transaction.

## Concurrency

The stock-balance repository requests a PostgreSQL update lock while loading an existing balance in the consume transaction. The dedicated PostgreSQL runtime suite verifies concurrent consumption and rollback behavior; see the Prompt 056-R2 final report for the observed runtime result.

## Insufficient stock

The current command compares requested quantity to `quantityOnHand`. If insufficient, it returns `BUSINESS_RULE_VIOLATION`/HTTP 400 before updating balance, movement, idempotency result, or success audit. Do not interpret this as an Order/KOT availability check.

## Ledger, audit, and transaction behavior

The balance, movement, idempotency result, and audit entry are written in the same Sequelize transaction. A successful operation uses the authenticated user as actor, outlet scope, the stock movement as resource, and includes quantity and manual reference metadata in the audit record. Failed operations do not create a successful `STOCK_CONSUMED` audit.

The PostgreSQL runtime test verifies rollback by installing a temporary trigger in its disposable test database that rejects a specifically tagged movement insert after the balance update has been issued. It confirms the balance, movement, idempotency result, and success audit remain unchanged, then drops the trigger and function. No application endpoint, production setting, or production failure hook is added.

## Browser surface

The authenticated Inventory route uses backend item, category, unit, stock-balance, and movement APIs. Context changes clear the loaded Inventory view before requesting the next outlet's data. Loading, empty, API error, and unauthorized/context-required states are displayed distinctly. The operator action is explicitly labelled **Consume Stock**; it uses the selected application outlet and an API-loaded item and sends a generated idempotency key with `MANUAL` reference metadata.

The Inventory surface does not accept an arbitrary organization, restaurant, or outlet, does not accept a client stock balance, and has no demo-data fallback. A successful consumption refreshes stock and movement data from the API. No POS, Order, KOT, KDS, or lifecycle behavior is changed.

## Realtime

No new realtime producer is added. The existing catalog has low-stock and out-of-stock events, but no inventory-consumed event is defined here. Inventory changes are shown after an API refresh.

## Not current contract

**Automatic Order/KOT inventory deduction is NOT implemented.** Order placement, KOT creation, KOT completion, or KOT-item completion does not call the inventory consume operation. No recipe/BOM or menu-item-to-inventory-item mapping exists, so no ingredient or consumption quantity is inferred.

## Acceptance evidence

The exact PostgreSQL, regression, live-browser, and build outcomes for this closure are recorded in [the Prompt 056-R2 final report](../implementation-reports/PROMPT-056-R2-INVENTORY-LIVE-ACCEPTANCE-FINAL.md). The preceding implementation and runtime reports remain historical records.
