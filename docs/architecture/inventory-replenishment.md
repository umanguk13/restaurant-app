# Inventory Replenishment Foundation

## Purpose

Prompt 059 adds outlet-scoped reorder settings, deterministic low-stock alerts, and an operator-controlled handoff to the existing Procurement purchase-order screen. It reuses Inventory items and stock balances; it does not add another stock ledger.

## Reorder configuration

`inventory_reorder_configs` stores one configuration per inventory item and outlet. Each record includes the restaurant scope, reorder point, reorder quantity, optional maximum stock level, enabled state, and timestamps. A database unique constraint on `(inventory_item_id, outlet_id)` prevents duplicate settings.

Reorder point must be non-negative. Reorder quantity must be positive. When a maximum stock level is set, it must be at least both the reorder point and reorder quantity. The API accepts only decimal strings that fit `DECIMAL(18, 6)`.

## Alert rule

The API evaluates enabled configurations against the Inventory balance's authoritative `quantity_available` value. A missing balance is treated as zero available stock.

- `LOW`: available stock is less than or equal to the reorder point.
- `NORMAL`: available stock is greater than the reorder point.

The default stock-alert query returns LOW rows. `status=NORMAL` and `status=ALL` are also supported. No CRITICAL threshold or hidden priority formula is introduced.

## Recommendation rule

A recommendation is returned only for LOW rows. If a maximum stock level exists, quantity is `max(0, maximumStockLevel - availableStock)`; otherwise the configured reorder quantity is returned. The backend calculates this result. Angular renders it and performs only input validation.

## Authorization

The outlet-scoped `inventory-reorder.READ` capability grants access to reorder settings and alerts. `inventory-reorder.MANAGE` grants only configuration creation/update. It does not grant stock mutation; existing `inventory-stock` capabilities continue to govern stock operations. The server enforces capabilities independently of frontend controls.

## Tenant scope

Restaurant and outlet identifiers are derived from authenticated request context. Tenant identifiers supplied in request bodies or query parameters are not accepted by these endpoints. Item/outlet/restaurant ownership is checked before writes, and every list query is constrained to the authenticated restaurant and outlet.

## Procurement handoff

The LOW alert's **Create Purchase Order** action navigates to the existing purchase-order creation screen carrying only the inventory item, suggested quantity, and outlet. The existing workflow still requires the operator to choose a supplier and enter unit cost before submitting. No supplier or price is inferred, and no purchase order is created by the handoff.

## Audit

Configuration writes and their `REORDER_CONFIG_CREATED` or `REORDER_CONFIG_UPDATED` success audit event share a database transaction. Audit failure rolls back the configuration change. Alert reads are not audited.

## Pagination and ordering

List APIs use the existing `{ data, pagination }` envelope with `page`, `pageSize`, `total`, and `totalPages`. Results order LOW before NORMAL, then available stock ascending, item name ascending, and item ID as a stable tie-breaker.

## Limitations

Prompt 059 is deterministic. It has no demand history analysis, lead-time model, safety-stock calculation, or automatic background replenishment. Alert evaluation occurs on request; there is no separate alert store or realtime producer.

## Future forecasting boundary

No AI or predictive demand forecasting exists. Any future forecast must be introduced as a distinct, explicitly validated feature and must not change the deterministic Prompt 059 rule silently.
