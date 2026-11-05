# Prompt 028A — Catalog Verification & Hardening

## Status

PARTIAL

## Existing Implementation Verified

- The catalog module already existed under `server/src/modules/catalog/` with domain entities, repositories, Sequelize models, use cases, controllers, routes, validators, and migration scaffolding.
- Authorization continued to use the existing Prompt 025 middleware and permission catalog.
- Audit logging continued to use the existing Prompt 026 audit service.
- Backend and client build pipelines already worked before the hardening pass.

## Changes Made

- Persisted `restaurantId` when creating menu categories.
- Hardened category lineage validation to reject self-parent and circular parent relationships.
- Enforced menu-item restaurant ownership against the selected menu.
- Added price-window validation and scoped price conflict checks for menu item pricing.
- Added availability date-window validation for menu item availability.
- Added audit events for catalog tax category, modifier group, modifier, price, availability, and modifier-attachment mutations.
- Added PostgreSQL-side protection for default menu uniqueness and catalog price/date integrity.
- Added catalog-focused tests for the hardened behavior.
- Updated the architecture docs and prompt log to reflect the verified catalog slice.

## Entity Coverage

- Menu
- MenuCategory
- MenuItem
- MenuItemPrice
- TaxCategory
- ModifierGroup
- Modifier
- MenuItemModifierGroup
- MenuItemAvailability

## Business Rules Verified

- Menu code is unique within a restaurant.
- Only one default menu is allowed per restaurant.
- Category code is unique within a menu.
- Category parentage must stay within the same menu.
- Self-parent categories are rejected.
- Circular category trees are rejected.
- Menu item SKU is unique within a restaurant.
- Menu item restaurant, menu, and category references must stay consistent.
- Tax category code is unique within a restaurant.
- Modifier group code is unique within a restaurant.
- Modifier code is unique within a modifier group.
- Duplicate item/modifier-group attachments are rejected.
- Modifier group selection bounds are validated.

## Pricing Verification

- Restaurant-level pricing is represented by `outletId = null`.
- Outlet-specific pricing is represented by `outletId = <outlet id>`.
- Outlet pricing is validated against the same restaurant as the menu item.
- Price values are stored as decimal strings and the database uses decimal columns for persistence.
- Price windows reject invalid date ranges.
- Default price conflicts are rejected per scope.
- Overlapping active price windows are rejected per scope.

## Authorization

- Catalog routes use the existing capability model and scoped authorization middleware.
- The catalog permission domains are already registered in the existing permission catalog.
- Generic authorization tests continue to cover 401, 403, success, and cross-scope denial behavior.
- Catalog-specific controller wiring was exercised in unit tests for the audited mutation paths.

## Audit

- Catalog mutations now record audit events through the existing audit service.
- Verified actions include `CREATE`, `UPDATE`, and `CONFIG_CHANGED`.
- Audit payloads include actor, organization, workspace, restaurant, and outlet context where applicable.
- Audit payloads preserve request id, resource type, resource id, and before/after state where relevant.
- Sensitive-value sanitization remains handled by the shared audit service.

## Database Constraints

- Verified foreign keys and scoped uniqueness remain in the catalog migration.
- Added partial unique protection for default menus at the database level.
- Added check constraints for menu item price ranges and non-negative prices.
- Added a check constraint for tax category rate non-negativity.
- Added a check constraint for modifier-group selection bounds.

## OpenAPI

- The catalog endpoints remain represented in the shared OpenAPI document.
- Verified catalog path presence includes menus, categories, items, prices, availability, modifier groups, modifiers, and tax categories.
- Documentation was updated to reflect the verified catalog relationships and permissions.
- Full per-endpoint response/schema parity was not expanded in this pass.

## Tests

Focused catalog tests:
- 3 suites
- 16 tests
- 16 passed
- 0 failed

Full backend test run:
- 24 suites
- 80 tests
- 80 passed
- 0 failed

## PostgreSQL Verification

NOT VERIFIED — live PostgreSQL integration unavailable.

## Backend Build

Passed with `npm run server:build`.

## Client Build

Passed with `npm run build:client`.

Warnings from the client build:
- Initial bundle exceeded the configured budget.
- Existing SCSS budget warnings remain in POS and online-ordering feature styles.

## Files Changed

- [server/src/modules/catalog/application/use-cases.ts](../../server/src/modules/catalog/application/use-cases.ts)
- [server/src/modules/catalog/domain/entities.ts](../../server/src/modules/catalog/domain/entities.ts)
- [server/src/modules/catalog/infrastructure/repositories.ts](../../server/src/modules/catalog/infrastructure/repositories.ts)
- [server/src/modules/catalog/infrastructure/migrations/006-create-catalog.ts](../../server/src/modules/catalog/infrastructure/migrations/006-create-catalog.ts)
- [server/src/modules/catalog/presentation/controllers.ts](../../server/src/modules/catalog/presentation/controllers.ts)
- [server/tests/unit/catalog.use-cases.test.ts](../../server/tests/unit/catalog.use-cases.test.ts)
- [server/tests/unit/catalog.validators.test.ts](../../server/tests/unit/catalog.validators.test.ts)
- [server/tests/unit/catalog.controllers.test.ts](../../server/tests/unit/catalog.controllers.test.ts)
- [docs/architecture/catalog.md](../../docs/architecture/catalog.md)
- [docs/architecture/entity-relationships.md](../../docs/architecture/entity-relationships.md)
- [docs/architecture/api-contract.md](../../docs/architecture/api-contract.md)
- [docs/architecture/authorization-contract.md](../../docs/architecture/authorization-contract.md)
- [docs/architecture/audit-logging.md](../../docs/architecture/audit-logging.md)
- [docs/prompt-log.md](../../docs/prompt-log.md)

## Remaining Gaps

- Live PostgreSQL migration and integration verification could not be completed in this environment.
- The shared OpenAPI document still uses a compact hand-written catalog surface and has not been expanded to full per-endpoint request/response parity in this pass.

## Not Implemented

Deferred by request:
- POS
- Orders
- KOT
- Kitchen
- Inventory
- Procurement
- Payments
- Customers
- Loyalty
- Reports
- Analytics
- Online Ordering workflow
- QR Ordering workflow
- Redis
- RabbitMQ
- WebSockets
- Module Federation
- AI
