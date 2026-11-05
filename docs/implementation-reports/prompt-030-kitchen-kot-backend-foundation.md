# Prompt 030 - Kitchen KOT & Kitchen/KDS Backend Foundation

## Summary
Implemented the backend kitchen module under `server/src/modules/kitchen/` using the existing clean architecture pattern. The module now covers kitchen and station management, KOT creation, KOT item tracking, numbering, idempotency, status histories, OpenAPI coverage, and route registration.

## What Changed
- Added kitchen domain entities and repository contracts.
- Added Sequelize models and migration `008-create-kitchen`.
- Added kitchen use cases with kitchen/station validation, KOT lifecycle handling, KOT item transitions, reprint, void, numbering, and idempotency.
- Added kitchen validators, controllers, and routes.
- Registered the kitchen router in the API composition layer.
- Registered kitchen models in the shared model bootstrap.
- Added kitchen-specific OpenAPI paths and schemas.
- Extended access permissions to include kitchen, kitchen-stations, kot, and kot-items capabilities.
- Extended audit action coverage for kitchen and KOT lifecycle events.
- Added focused kitchen OpenAPI and integration tests.

## Validation
- `npm run server:test -- --runInBand server/tests/unit/openapi.kitchen.test.ts server/tests/integration/kitchen.routes.test.ts`
- `npm run server:build`
- `npm run server:test -- --runInBand`

## Notes
- Kitchen and KOT records follow the same clean architecture and tenant-scoping conventions as the existing orders module.
- The KOT foundation is intentionally backend-only and does not introduce frontend KDS wiring.
- The implementation uses the existing authorization, audit, tenancy, restaurant settings, and order foundations rather than introducing parallel systems.