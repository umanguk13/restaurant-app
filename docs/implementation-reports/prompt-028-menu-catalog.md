# Prompt 028 - Menu & Catalog Management Backend

## Summary
Implemented the backend catalog module under `server/src/modules/catalog/` using the existing clean architecture pattern. The module now covers menus, categories, items, tax categories, modifier groups, modifiers, item prices, item modifier group assignments, and item availability.

## What Changed
- Added catalog domain entities and repository contracts.
- Added Sequelize models and migration `006-create-catalog`.
- Added catalog use cases with restaurant/menu/category ownership checks.
- Added catalog validators, controllers, and routes.
- Registered the catalog router in the API composition layer.
- Registered catalog models in the shared model bootstrap.
- Registered catalog migration in the migration runner.
- Extended access permissions to include catalog capabilities.
- Added OpenAPI documentation entries for the new catalog endpoints.
- Added focused catalog unit and integration tests.

## Validation
- `npm run server:build`
- `npm run server:test -- --runTestsByPath server/tests/unit/catalog.use-cases.test.ts server/tests/unit/openapi.catalog.test.ts server/tests/integration/catalog.routes.test.ts`

## Notes
- Catalog resources are restaurant-scoped and use the existing authorization and audit patterns.
- Default menu uniqueness is enforced at the application layer before persistence.
- The module is aligned to the frontend contract vocabulary without introducing a parallel catalog system.
