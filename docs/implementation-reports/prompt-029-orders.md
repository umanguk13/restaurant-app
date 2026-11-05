# Prompt 029 - Orders & Order Lifecycle Backend Foundation

## Summary
Implemented the backend orders module under `server/src/modules/orders/` using the existing clean architecture pattern. The module now covers order creation, updates, lifecycle transitions, pricing snapshots, idempotency, order numbering, and order history persistence.

## What Changed
- Added orders domain entities and repository contracts.
- Added Sequelize models and migration `007-create-orders`.
- Added orders use cases with pricing, tax, and lifecycle validation.
- Added orders validators, controllers, and routes.
- Registered the orders router in the API composition layer.
- Registered orders models in the shared model bootstrap.
- Added order-specific OpenAPI paths and schemas.
- Extended access permissions to include order capabilities.
- Extended audit action coverage for order lifecycle events.
- Added focused orders unit, OpenAPI, and integration tests.

## Validation
- `npx jest --config server/jest.config.cjs --runInBand server/tests/unit/orders.use-cases.test.ts server/tests/unit/openapi.orders.test.ts server/tests/integration/orders.routes.test.ts`
- `npm run server:build`
- `npm run build:client`
- `npm run server:test`

## Notes
- Order totals are server-calculated and stored as snapshots to preserve historical accuracy.
- Order numbering is transaction-safe and scoped by the configured restaurant or outlet period.
- Orders rely on the existing authorization, audit, catalog, and restaurant settings foundations rather than introducing parallel systems.