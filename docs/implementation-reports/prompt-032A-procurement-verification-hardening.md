# Prompt 032A - Procurement Verification & Hardening

## Status

COMPLETE

## 1. Existing Implementation Reviewed

Reviewed the existing procurement module under `server/src/modules/procurement/`, including domain contracts, application use cases, Sequelize models, repositories, presentation routes/controllers/validators, model bootstrap, OpenAPI registration, access-control permissions, audit actions, and the procurement migration.

## 2. Issues Found

- `createProcurementUseCases()` exposed `listPurchaseOrderHistory`, but the controller called `listSupplierPurchaseHistory`.
- `refreshPurchaseOrderState()` was recalculating purchase-order totals from receipt-driven item state instead of preserving authoritative PO financial totals.

## 3. Fixes Applied

- Renamed the use-case export to `listSupplierPurchaseHistory` so it matches the controller and route wiring.
- Simplified `refreshPurchaseOrderState()` to update purchase-order status only during receipt reconciliation.
- Added focused procurement tests covering totals, state transitions, idempotency replay/conflict, receipt reconciliation, OpenAPI parity, permissions, and DB-disabled route fallback.

## 4. Supplier Verification

- Supplier restaurant ownership is enforced through tenant checks and restaurant-scoped lookups.
- Duplicate supplier codes are rejected per restaurant.
- `ACTIVE` / `INACTIVE` status is supported.
- Inactive suppliers are rejected for new purchase orders.
- Email validation and unknown-field rejection are enforced by Joi validators.
- Cross-restaurant references are rejected.
- Supplier records are retained with restrictive foreign keys rather than destructively deleted.

## 5. Purchase Order Verification

- Purchase orders include `restaurantId`, `outletId`, `supplierId`, PO number, status, dates, currency, subtotal, discount, tax, shipping, total, creator, approval metadata, and cancellation metadata.
- Purchase-order items preserve inventory snapshots for description and SKU.
- Totals are computed in the backend application layer rather than trusting client-supplied financial totals.

## 6. PO State Machine Verification

- Verified transitions include `DRAFT -> SUBMITTED -> APPROVED -> PARTIALLY_RECEIVED -> RECEIVED`.
- Verified `SUBMITTED -> REJECTED` and cancellation paths.
- Illegal transitions such as `DRAFT -> APPROVED`, `DRAFT -> RECEIVED`, `REJECTED -> APPROVED`, `RECEIVED -> APPROVED`, and `RECEIVED -> CANCELLED` are rejected by the use-case layer.

## 7. Goods Receipt Verification

- Goods receipts include `restaurantId`, `outletId`, `purchaseOrderId`, `receiptNumber`, `status`, `receivedAt`, `receivedByUserId`, and `notes`.
- Goods receipt items include purchase-order item linkage, inventory item linkage, ordered quantity snapshot, received quantity, accepted quantity, rejected quantity, unit cost, batch, lot, expiry, and rejection reason.
- Quantity validation enforces non-negative values and `acceptedQuantity + rejectedQuantity <= receivedQuantity`.

## 8. Quantity Reconciliation

- Receipt posting updates cumulative received quantities on purchase-order items.
- Purchase-order status advances to `PARTIALLY_RECEIVED` or `RECEIVED` based on cumulative received quantities.
- Over-receipt is rejected.

## 9. Idempotency Verification

- Existing request-hash idempotency keys are reused; no new idempotency table was added.
- Procurement commands support idempotent replay and same-key/different-payload conflict handling.
- Verified by focused use-case tests for PO submit replay and conflict handling.

## 10. Authorization Verification

- Procurement capability families are present in the foundational permission catalog.
- Route wiring uses the existing authentication and authorization middleware pattern with scope resolution.
- Focused permissions tests verify the procurement capability codes are present in the seeded catalog.

## 11. Audit Verification

- Procurement audit actions are present for supplier, purchase-order, and goods-receipt operations.
- Audit writes include actor, organization, workspace, restaurant, outlet, requestId, resource, before state, and after state through the shared audit service.

## 12. Database/Migration Verification

Migration filename: `server/src/modules/procurement/infrastructure/migrations/010-create-procurement.ts`

Verified tables:

- `suppliers`
- `purchase_orders`
- `purchase_order_items`
- `goods_receipts`
- `goods_receipt_items`
- `purchase_order_number_counters`
- `goods_receipt_number_counters`
- `procurement_idempotency_keys`

The migration uses restrictive foreign-key behavior where appropriate and does not introduce `sequelize.sync()`.

## 13. API Endpoints

- `GET /api/v1/procurement/suppliers`
- `POST /api/v1/procurement/suppliers`
- `GET /api/v1/procurement/suppliers/{id}`
- `PATCH /api/v1/procurement/suppliers/{id}`
- `GET /api/v1/procurement/suppliers/{supplierId}/purchase-orders`
- `GET /api/v1/procurement/purchase-orders`
- `POST /api/v1/procurement/purchase-orders`
- `GET /api/v1/procurement/purchase-orders/{id}`
- `PATCH /api/v1/procurement/purchase-orders/{id}`
- `POST /api/v1/procurement/purchase-orders/{id}/submit`
- `POST /api/v1/procurement/purchase-orders/{id}/approve`
- `POST /api/v1/procurement/purchase-orders/{id}/reject`
- `POST /api/v1/procurement/purchase-orders/{id}/cancel`
- `GET /api/v1/procurement/goods-receipts`
- `POST /api/v1/procurement/goods-receipts`
- `GET /api/v1/procurement/goods-receipts/{id}`
- `POST /api/v1/procurement/goods-receipts/{id}/post`
- `POST /api/v1/procurement/goods-receipts/{id}/cancel`

## 14. OpenAPI Verification

Route/schema parity is verified by focused OpenAPI tests for procurement. The implemented paths, reusable schemas, and idempotency headers are documented in the shared OpenAPI spec.

## 15. Tests

Focused procurement tests:
- Command: `npx jest --config server/jest.config.cjs server/tests/unit/procurement.use-cases.test.ts server/tests/unit/openapi.procurement.test.ts server/tests/unit/access.permissions.test.ts server/tests/integration/procurement.routes.test.ts --runInBand`
- Result: 4 suites passed, 9 tests passed, 0 failed

Full backend test suite:
- Command: `npm run server:test`
- Result: 38 suites passed, 109 tests passed, 0 failed

## 16. Backend Build

- Command: `npm run server:build`
- Result: passed

## 17. Client Build

- Command: `npm run build:client`
- Result: passed with existing bundle-budget warnings

## 18. PostgreSQL

NOT VERIFIED

## 19. Known Limitations

- Live PostgreSQL runtime verification was not available in this workspace.
- Currency/quantity reconciliation was verified by unit tests rather than a live database concurrency run.

## 20. Explicit Future Boundary

Goods Receipt to Inventory `StockBalance` / `StockMovement` integration remains intentionally deferred.