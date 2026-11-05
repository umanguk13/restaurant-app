# Canonical Domain Model

This repository now treats the restaurant platform as a nested multi-tenant system:

Organization
  -> Workspace
  -> Restaurant
  -> Outlet

The canonical shared types live in [client/src/app/core/api/api.contracts.ts](../../client/src/app/core/api/api.contracts.ts).

The first implemented backend domain module now lives under `server/src/modules/tenancy/` and covers Organization -> Workspace -> Restaurant -> Outlet.

## Design rules

- Use UUID-style identifiers for externally visible entities.
- Keep API naming in camelCase.
- Keep ownership explicit and only attach the context IDs that are meaningful to the entity.
- Preserve soft delete as optional, not universal.
- Keep the current Angular app working with mock data while the canonical contract is adopted.

## Core domain groups

- Core: Organization, Workspace, Restaurant, Outlet, User, Role, Permission
- Catalog: Menu, MenuCategory, MenuItem, ModifierGroup, Modifier, TaxCategory
- Customer: Customer, CustomerAddress, LoyaltyAccount, LoyaltyTransaction
- Sales: Order, OrderItem, OrderPayment, OrderDiscount, OrderTax, OrderStatusHistory
- Kitchen: Kitchen, KitchenStation, KOT, KOTItem, KitchenOrderStatus
- Inventory: InventoryItem, InventoryCategory, InventoryUnit, StockBalance, StockMovement
- Procurement: Supplier, PurchaseOrder, PurchaseOrderItem, GoodsReceipt
- Finance: Payment, PaymentMethod, TaxRecord, Discount
- Reporting: ReportDefinition, ReportExecution, AnalyticsMetric
- Online ordering: OnlineOrderChannel, OnlineOrderSettings, QRTable, OrderingSession
- Settings: RestaurantSettings, OutletSettings, NotificationSettings

## Ownership summary

- Organization owns Workspace.
- Workspace owns Restaurant.
- Restaurant owns Outlet, Menu, Catalog, Customers, Inventory, Suppliers, Orders, Payments, Reporting, and most settings.
- Outlet owns operational stock balances, order execution, KOT traffic, and outlet-specific settings.
- User is separate from access and may be assigned multiple roles across multiple scopes.

## Frontend consistency notes

The current feature services still contain UI-specific labels, mock IDs, and some legacy CRM-style numeric IDs. Those remain in place for compatibility, but they are not the canonical contract.

The canonical contract standardizes on:

- `restaurantId`, `outletId`, `workspaceId`, `organizationId`
- `createdAt`, `updatedAt`
- `status` enums in uppercase
- API-facing DTOs that are separate from database models