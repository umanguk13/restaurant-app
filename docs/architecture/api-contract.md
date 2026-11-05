# API Contract

The future backend API is contract-first and versioned under `/api/v1`.

## Resource groups

The backend tenancy module already implements the first four resource groups below.

- `/api/v1/organizations`
- `/api/v1/workspaces`
- `/api/v1/restaurants`
- `/api/v1/outlets`
- `/api/v1/users`
- `/api/v1/roles`
- `/api/v1/permissions`
- `/api/v1/audit-logs`
- `/api/v1/menus`
- `/api/v1/menu-categories`
- `/api/v1/menu-items`
- `/api/v1/menu-item-prices`
- `/api/v1/menu-items/{id}/modifier-groups`
- `/api/v1/menu-items/{id}/availability`
- `/api/v1/tax-categories`
- `/api/v1/modifier-groups`
- `/api/v1/modifiers`
- `/api/v1/menu-item-availability`
- `/api/v1/menu-item-modifier-groups`
- `/api/v1/customers`
- `/api/v1/loyalty`
- `/api/v1/orders`
- `/api/v1/kots`
- `/api/v1/kitchens`
- `/api/v1/inventory`
- `/api/v1/stock`
- `/api/v1/suppliers`
- `/api/v1/procurement`
- `/api/v1/purchase-orders`
- `/api/v1/payments`
- `/api/v1/reports`
- `/api/v1/analytics`
- `/api/v1/online-ordering`
- `/api/v1/qr`

## CRUD shape

- `GET /api/v1/{resource}`
- `GET /api/v1/{resource}/{id}`
- `POST /api/v1/{resource}`
- `PATCH /api/v1/{resource}/{id}`
- `DELETE /api/v1/{resource}/{id}` only for resources that can be physically removed

Operational and financial records such as orders, payments, stock movements, and KOTs should prefer status transitions, reversals, or cancellation workflows.

## Response envelopes

Single resource:

```json
{
  "data": {}
}
```

List response:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

Mutation response:

```json
{
  "data": {},
  "message": "Created successfully"
}
```

## Query contract

Standard query parameters:

- `page`
- `pageSize`
- `search`
- `sortBy`
- `sortOrder`

Resource-specific filters may be added when they are meaningful to the resource, such as `status`, `restaurantId`, `outletId`, `fromDate`, `toDate`, `categoryId`, `supplierId`, or `customerId`.

Catalog filters documented by the generated OpenAPI contract match the implemented validators:

- menus: `restaurantId`, `status`
- menu categories: `menuId`, `restaurantId`, `status`
- menu items: `restaurantId`, `menuId`, `categoryId`, `status`, `itemType`, `isAvailable`, `search`
- menu item prices: `menuItemId`, `outletId`, `status`
- tax categories: `restaurantId`, `status`
- modifier groups: `restaurantId`, `status`
- modifiers: `modifierGroupId`, `status`
- availability: path-scoped `menuItemId` plus `outletId`

Order filters documented by the generated OpenAPI contract match the implemented validators:

- orders: `restaurantId`, `outletId`, `status`, `orderType`, `source`, `customerId`, `orderNumber`, `search`, `fromDate`, `toDate`

Order create and status-transition endpoints are idempotency-sensitive and are designed to tolerate repeat submissions through the `Idempotency-Key` header.

Catalog list endpoints use the canonical `data` and `pagination` envelope, and catalog mutation endpoints use `data` plus an optional `message`.

Order list endpoints use the same canonical `data` and `pagination` envelope, and order mutation endpoints use `data` plus an optional `message`.

The audit list endpoint uses the canonical query filters for tenant scope, actor, action, status, resource, request id, date range, pagination, and `sortBy=createdAt`.

## Context propagation

The preferred transport contract is header-based context propagation using only the IDs that are active in the current scope:

- `X-Organization-Id`
- `X-Workspace-Id`
- `X-Restaurant-Id`
- `X-Outlet-Id`

Public QR and ordering flows may also use path-based context when that is clearer for the user-facing route.

## Idempotency

Future critical operations should support idempotency protection, especially for:

- payment creation
- order submission
- purchase order submission
- stock movement creation
- online order creation

The expected transport mechanism is an `Idempotency-Key` header.

## Versioning

Breaking changes should produce a new API version rather than silently changing the contract.

Restaurant administration uses singleton settings endpoints rather than generic CRUD because the configuration is owner-scoped and not a collection of independent records.

- `GET /api/v1/restaurants/:restaurantId/settings`
- `PUT /api/v1/restaurants/:restaurantId/settings`
- `GET /api/v1/restaurants/:restaurantId/settings/notifications`
- `PUT /api/v1/restaurants/:restaurantId/settings/notifications`
- `GET /api/v1/outlets/:outletId/settings`
- `PUT /api/v1/outlets/:outletId/settings`

## Catalog rules

- Menu, category, item, price, tax category, modifier group, modifier, and availability routes are restaurant-scoped.
- Menu item prices support both restaurant-level rows and outlet-specific overrides.
- Menu item availability is independent from item status and may be outlet-specific.
- Catalog mutations use the existing audit trail and scoped authorization model.

## Orders rules

- Order list and detail routes are restaurant-scoped, with outlet scoping applied where the order belongs to an outlet.
- Order creation snapshots catalog pricing and tax definitions at write time.
- Order mutations prefer status transitions and cancellation workflows over physical deletion.
- Order creation and submission routes should be protected by idempotency headers.