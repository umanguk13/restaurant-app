# Entity Relationships

The canonical contract uses the following relationship map.

The backend tenancy module implements the top-level portion of this map first: Organization -> Workspace -> Restaurant -> Outlet.

```mermaid
flowchart TD
  Organization --> Workspace --> Restaurant --> Outlet

  Organization --> User
  Organization --> Role
  Organization --> AuditLog
  Role --> Permission
  User --> UserRoleAssignment --> Role
  Role --> RolePermission --> Permission
  User --> Session
  User --> AuditLog
  Session --> AuditLog

  Restaurant --> Menu
  Menu --> MenuCategory --> MenuItem
  MenuItem --> MenuItemPrice
  MenuItem --> MenuItemAvailability
  MenuItem --> MenuItemModifierGroup --> ModifierGroup --> Modifier
  Restaurant --> TaxCategory
  Restaurant --> ModifierGroup
  MenuCategory --> MenuCategory

  Restaurant --> Customer
  Customer --> CustomerAddress
  Customer --> LoyaltyAccount --> LoyaltyTransaction

  Restaurant --> Order
  Order --> OrderItem
  OrderItem --> OrderItemModifier
  Order --> OrderPayment
  Order --> OrderDiscount
  Order --> OrderTax
  Order --> OrderStatusHistory
  Restaurant --> OrderNumberCounter
  Restaurant --> OrderIdempotencyKey

  Restaurant --> Kitchen
  Kitchen --> KitchenStation
  Order --> KOT --> KOTItem --> KitchenStation

  Restaurant --> InventoryItem
  InventoryItem --> StockBalance
  InventoryItem --> StockMovement

  Restaurant --> Supplier --> PurchaseOrder --> PurchaseOrderItem --> GoodsReceipt

  Restaurant --> Payment
  Restaurant --> ReportDefinition --> ReportExecution
  Restaurant --> AnalyticsMetric
```

## Notes

- Order activity is outlet-scoped, but the order itself still belongs to a restaurant.
- Order items, discounts, taxes, payments, and status history are stored as order snapshots so historical orders remain stable.
- Inventory master data belongs to the restaurant, while operational balances are outlet-specific.
- Online ordering feeds back into the canonical Order model rather than creating a separate sales model.
- User access is represented through role assignments and scoped permissions, not embedded permission blobs.
- Authentication sessions belong to a user and support refresh-token rotation without duplicating authorization data.
- Audit logs capture tenant scope, actor identity, session identity, and the request that produced the event.
- Authorization evaluates the scoped chain User -> UserRoleAssignment -> Role -> RolePermission -> Permission against the requested organization/workspace/restaurant/outlet resource.
- Restaurant settings belong to Restaurant and remain singleton per restaurant.
- Outlet settings belong to Outlet and remain singleton per outlet.
- Restaurant notification settings belong to Restaurant and remain singleton per restaurant.
- Catalog menus, categories, items, prices, tax categories, modifier groups, modifiers, modifier attachments, and availability all remain restaurant-scoped, with outlet scoping only for price and availability overrides.
- Category parentage is menu-local and circular category trees are rejected.