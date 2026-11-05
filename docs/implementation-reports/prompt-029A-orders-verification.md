# Prompt 029A — Orders Verification & Hardening

## Status

PARTIAL

## Existing Implementation Reviewed

Reviewed the implemented orders slice under `server/src/modules/orders/` and the surrounding foundations under catalog, restaurant-admin, authorization, audit, access, auth, tenancy, OpenAPI, routing, tests, and shared infrastructure.

## Findings

- The orders module was broadly implemented and aligned with the prompt requirements.
- One concrete cross-module gap was found in the access-control validator: the permission admin schemas did not yet allow the new `orders` domain and lifecycle actions. That would have blocked managing the new order capabilities through the existing access-control API. The validator was updated.
- Live PostgreSQL concurrency and rollback behavior were not verified in this environment, so database-level proof of concurrent order-number allocation remains unverified.

## Changes Made

- Updated the access-control validator to allow the `orders` permission domain and the `PLACE`, `CONFIRM`, `CANCEL`, and `STATUS` actions.
- Added focused orders test coverage for snapshot stability and modifier-selection bounds.
- Hardened `placeOrder` so it revalidates the draft snapshot against the current catalog before finalization and rejects stale pricing, modifier, or totals data.
- Expanded the orders architecture document with lifecycle, numbering, calculation, discount, tax, payment, idempotency, audit, and limitation notes.
- Added this verification report and updated the prompt log index.

## Order Entity Verification

- Verified order persistence includes the required fields: `organizationId`, `workspaceId`, `restaurantId`, `outletId`, `orderNumber`, `orderType`, `status`, nullable `customerId`, nullable `tableId`, nullable `orderingSessionId`, `source`, `currency`, `subtotal`, `discountTotal`, `taxTotal`, `serviceChargeTotal`, `roundingAdjustment`, `grandTotal`, `notes`, `placedAt`, `confirmedAt`, `completedAt`, `cancelledAt`, `cancelReason`, `createdBy`, `updatedBy`, `createdAt`, and `updatedAt`.
- Verified persisted child entities for `OrderItem`, `OrderItemModifier`, `OrderDiscount`, `OrderTax`, `OrderPayment`, and `OrderStatusHistory`.
- Verified the implementation uses conventional snake_case database columns and maps them back to the canonical domain fields.

## Lifecycle Verification

- Verified supported order types: `DINE_IN`, `TAKEAWAY`, `DELIVERY`, `PICKUP`, `ONLINE`, and `QR_ORDER`.
- Verified `source` is tracked separately from `orderType` with the expected source values: `POS`, `ONLINE`, `QR`, `API`, `IMPORT`, and `ADMIN`.
- Verified the central status model includes `DRAFT`, `PLACED`, `CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`, and `CANCELLED`.
- Verified invalid status strings are rejected through validation rather than being persisted directly.
- Verified lifecycle transitions are centralized in the use-case layer rather than controllers.
- Verified `placeOrder` now performs draft snapshot validation before transitioning `DRAFT -> PLACED`.

## Status History

- Verified successful transitions create `OrderStatusHistory` rows with `orderId`, `fromStatus`, `toStatus`, `changedBy`, `reason`, `metadata`, `createdAt`, and `updatedAt`.
- Verified initial order creation writes an initial history entry for the draft state.
- Verified no public API exposes direct modification of status-history rows.

## Order Numbering

- Verified numbering uses `prefix`, `startingNumber`, and `resetFrequency` from the restaurant/outlet settings model.
- Verified supported reset frequencies include `NEVER`, `DAILY`, `MONTHLY`, and `YEARLY`.
- Verified the repository uses a dedicated counter table with a uniqueness constraint and a single atomic PostgreSQL upsert/increment statement instead of `MAX()+1`.
- Concurrency behavior was reviewed in code, but not live-tested against PostgreSQL in this environment.

## Catalog Integration

- Verified order creation resolves the menu item from the catalog, checks that it exists, checks that it is active, checks availability, resolves the applicable price, and validates modifier-group attachment and bounds.
- Verified order snapshots persist catalog-derived values so later catalog changes do not rewrite historical orders.
- Verified outlet availability and outlet-specific pricing are respected where configured.

## Snapshot Verification

- Verified `OrderItem` snapshots store at least `menuItemId`, `sku`, `name`, and `unitPrice`.
- Verified `OrderItemModifier` snapshots store `modifierId`, `name`, `priceAdjustment`, `quantity`, and `totalAdjustment`.
- Verified `OrderTax` snapshots store `taxCategoryId` when available, `name`, `rate`, `taxableAmount`, and `amount`.
- Verified the focused test suite keeps the original order snapshot stable even when catalog pricing changes later.

## Pricing Calculation

- Verified financial math uses the decimal-safe helpers in the orders service layer rather than floating-point arithmetic.
- Verified the implemented formula derives line subtotal, subtotal, discount total, tax total, service-charge total, rounding adjustment, and grand total on the server.
- Verified client-provided subtotal/tax/grand-total values are not trusted as the source of truth.

## Discounts

- Verified order discounts support `PERCENTAGE` and `FIXED` snapshot types.
- Verified discounts are capped so they do not exceed the applicable amount.
- Verified discount rows are persisted as order snapshots rather than reconstructed from active discount configuration later.

## Taxes

- Verified tax rows persist historical tax snapshots with `name`, `rate`, `taxableAmount`, and `amount`.
- Verified historical orders do not depend on current tax-category state to reconstruct totals.

## Payments Foundation

- Verified `OrderPayment` exists with the required lifecycle fields and constrained method/status enums.
- Verified the implementation provides the payment foundation without introducing payment-gateway processing.
- Verified the order model can represent unpaid and partially paid states without forcing payment total to equal grand total.

## Authorization

- Verified order routes use the existing scoped capability model rather than hard-coded roles.
- Verified the new order permissions are represented in the access-control capability definitions.
- Verified the permission admin validator now accepts the new `orders` domain and lifecycle actions.
- Cross-tenant and cross-scope rejection behavior is handled by the existing authorization middleware contract.

## Audit

- Verified important order mutations generate audit records, including creation, update, placement, confirmation, cancellation, and lifecycle transitions.
- Verified audit records capture actor context, tenant context, request id, resource type, resource id, and before/after state.
- Verified the implementation uses the existing audit service rather than a parallel audit mechanism.

## Idempotency

- Verified idempotency keys are scoped by restaurant, outlet, and key value.
- Verified same-key/same-payload retries resolve to the existing order.
- Verified same-key/conflicting-payload requests are rejected.
- Verified successful retries do not create duplicate finalized orders.

## Database Constraints

- Verified the migration creates dedicated tables for orders, items, item modifiers, discounts, taxes, payments, status history, number counters, and idempotency keys.
- Verified foreign keys, indexes, and uniqueness constraints are present for the main order and counter tables.
- Verified numeric columns use fixed-precision decimal types.
- Verified the design avoids unsafe cascading deletes for historical order data by using restrictive or null-setting references where appropriate.

## API Contract

- Verified the implemented routes include `GET /api/v1/orders`, `GET /api/v1/orders/:id`, `POST /api/v1/orders`, `PATCH /api/v1/orders/:id`, `POST /api/v1/orders/:id/place`, `POST /api/v1/orders/:id/confirm`, `POST /api/v1/orders/:id/cancel`, `POST /api/v1/orders/:id/status`, and `GET /api/v1/orders/:id/status-history`.
- Verified list endpoints use the existing `data` plus `pagination` envelope.
- Verified mutation endpoints use the existing `data` plus optional `message` contract.
- Verified the orders list supports the expected filters: `restaurantId`, `outletId`, `status`, `orderType`, `source`, `customerId`, `fromDate`, `toDate`, and `orderNumber`.

## OpenAPI

- Verified the OpenAPI builder includes reusable order schemas and the implemented orders route surface.
- Verified the route/OpenAPI parity test covers the actual implemented order endpoints.
- Verified reusable schemas exist for `Order`, `OrderItem`, `OrderItemModifier`, `OrderDiscount`, `OrderTax`, `OrderPayment`, and `OrderStatusHistory`.

## Tests

- Focused orders suites passed: `server/tests/unit/orders.use-cases.test.ts`, `server/tests/unit/openapi.orders.test.ts`, and `server/tests/integration/orders.routes.test.ts`.
- Full server suite passed with 89 tests: `npm run server:test`.
- Server build passed: `npm run server:build`.
- Client build passed with existing budget warnings: `npm run build:client`.

## PostgreSQL Verification

- NOT VERIFIED — live PostgreSQL unavailable in this environment.
- The numbering and rollback behavior were reviewed in code and exercised through focused tests, but not proved against a live database connection here.

## Backend Build

- Passed: `npm run server:build`

## Client Build

- Passed with warnings: `npm run build:client`
- Warnings observed: initial bundle budget exceeded, and the existing POS / online-ordering SCSS budgets were slightly over limit.

## Files Changed

- `server/src/modules/access/presentation/validators.ts`
- `server/tests/unit/orders.use-cases.test.ts`
- `docs/architecture/orders.md`
- `docs/prompt-log.md`
- `docs/implementation-reports/prompt-029A-orders-verification.md`

## Remaining Gaps

- Live PostgreSQL concurrency and rollback proof remains unverified.
- Service-charge business rules remain intentionally minimal and defer richer configuration.
- Payment gateway integration is still out of scope.

## Not Implemented

- KOT
- Kitchen/KDS
- Inventory
- Procurement
- Payment gateway processing
- Customers/CRM
- Loyalty
- Online Ordering workflow
- QR Ordering workflow
- Redis
- RabbitMQ
- WebSockets
- Module Federation
- AI