# Prompt 020 - Canonical Domain Model & Frontend API Contract

**Status:** Complete

## Result Log

Prompt 020 established the canonical frontend contract for the restaurant platform and documented the future backend API shape without implementing server logic. The Angular client was kept working while the shared API/domain contract layer was normalized around the restaurant operations hierarchy.

## Completed

- Inspected the current Angular routes, shared API layer, and feature services to anchor the contract in the actual frontend implementation.
- Defined a canonical multi-tenant hierarchy: Organization -> Workspace -> Restaurant -> Outlet.
- Added a centralized shared contract layer in `client/src/app/core/api/api.contracts.ts`.
- Standardized UUID-style identifiers, base entity fields, context ownership, pagination, list responses, single responses, and normalized error envelopes.
- Defined the canonical domain entities for core, catalog, customer, sales, kitchen, inventory, procurement, finance, reporting, online ordering, and settings.
- Documented the future API resource groups under `/api/v1`.
- Documented context propagation using restaurant/outlet-aware headers.
- Defined the frontend authorization abstraction using capability checks instead of role-name branching.
- Captured audit, idempotency, versioning, and error-handling expectations for future backend implementation.
- Added architecture documentation under `docs/architecture/` for the domain model, entity relationships, API contract, authorization contract, and API error contract.
- Preserved the existing mock-driven Angular app and did not replace the frontend architecture.

## Source Files Modified

- `client/src/app/core/api/api.contracts.ts`
- `client/src/app/core/api/api.types.ts`

## Documentation Files Created/Modified

- `docs/api-contracts.md`
- `docs/angular-api-data-layer.md`
- `docs/architecture/domain-model.md`
- `docs/architecture/entity-relationships.md`
- `docs/architecture/api-contract.md`
- `docs/architecture/authorization-contract.md`
- `docs/architecture/api-error-contract.md`
- `docs/prompt-log.md`

## Domain Entities Defined

- Organization
- Workspace
- Restaurant
- Outlet
- User
- Role
- Permission
- UserRoleAssignment
- RolePermission
- Menu
- MenuCategory
- MenuItem
- ModifierGroup
- Modifier
- TaxCategory
- Customer
- CustomerAddress
- LoyaltyAccount
- LoyaltyTransaction
- Order
- OrderItem
- OrderPayment
- OrderDiscount
- OrderTax
- OrderStatusHistory
- Kitchen
- KitchenStation
- KOT
- KOTItem
- InventoryItem
- InventoryCategory
- InventoryUnit
- StockBalance
- StockMovement
- Supplier
- PurchaseOrder
- PurchaseOrderItem
- GoodsReceipt
- Payment
- TaxRecord
- Discount
- ReportDefinition
- ReportExecution
- AnalyticsMetric
- OnlineOrderChannel
- OnlineOrderSettings
- QRTable
- OrderingSession
- RestaurantSettings
- OutletSettings
- NotificationSettings
- AuditLog

## API Resource Groups Defined

- organizations
- workspaces
- restaurants
- outlets
- users
- roles
- permissions
- menus
- menu-categories
- menu-items
- customers
- loyalty
- orders
- kots
- kitchens
- inventory
- stock
- suppliers
- procurement
- purchase-orders
- payments
- reports
- analytics
- online-ordering
- qr

## Common API Contracts

- Pagination: `page`, `pageSize`, `total`, `totalPages`
- List response: `data` plus `pagination`
- Single response: `data`
- Mutation response: `data` plus optional `message`
- Errors: normalized `error.code`, `error.message`, `error.details`, `requestId`
- Validation: field-level arrays under `details`
- Filters: `status`, `restaurantId`, `outletId`, `fromDate`, `toDate`, `categoryId`, `supplierId`, `customerId`
- Sorting: `sortBy` and `sortOrder`

## Context Contract

The canonical context hierarchy is Organization -> Workspace -> Restaurant -> Outlet. The shared contract documents header-based propagation with `X-Organization-Id`, `X-Workspace-Id`, `X-Restaurant-Id`, and `X-Outlet-Id`, while allowing path-based context where that is clearer for public QR/ordering flows.

## Authorization Contract

The frontend authorization abstraction is capability-based through `can(domain, action, scope?)`. Permissions are normalized with scoped role assignments rather than embedded as unstructured user-role blobs.

## Audit Contract

The future `AuditLog` contract was defined for user changes, role/permission changes, restaurant configuration, menu price changes, inventory adjustments, procurement changes, payment actions, and order cancellation/refund activity.

## Frontend Compatibility

The existing frontend still works. The shared contract was added in a compatibility-safe way and the app continues to use the existing mock-driven feature services.

## Validation

Command executed:

```text
npm run build:client
```

Result:

- Build succeeded.
- Angular emitted only pre-existing bundle budget warnings.

## Backend

NO BACKEND IMPLEMENTATION WAS CREATED.

## Database

NO DATABASE/SEQUELIZE/POSTGRES CHANGES WERE CREATED.

## Module Federation

NO MODULE FEDERATION WORK WAS CREATED.

## Final Status

Prompt 020 is complete. The canonical domain model and frontend API contract are now documented and the Angular client remains buildable.