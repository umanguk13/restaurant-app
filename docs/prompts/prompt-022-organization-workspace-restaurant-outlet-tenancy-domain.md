# Prompt 022 - Organization, Workspace, Restaurant & Outlet Tenancy Domain

**Status:** Complete

## Result Log

Prompt 022 implemented the first real backend business domain for the restaurant platform: the nested tenancy hierarchy of Organization -> Workspace -> Restaurant -> Outlet. The backend now has domain entities, repository contracts, Sequelize-backed persistence, validation, controllers, routes, migration scaffolding, and tests for the tenancy slice.

## Completed

- Added the tenancy domain module under `server/src/modules/tenancy/`.
- Defined canonical domain entities and hierarchy-aware create/update/list contracts for Organization, Workspace, Restaurant, and Outlet.
- Added repository interfaces and Sequelize-backed repository implementations.
- Added service-layer use cases that validate parent existence before creating child records.
- Added Sequelize model definitions and a migration for the tenancy tables.
- Added Joi validation schemas for all tenancy endpoints.
- Added Express controllers and routes for `/api/v1/organizations`, `/workspaces`, `/restaurants`, and `/outlets`.
- Added a database-unavailable fallback so the app still boots when PostgreSQL is not configured.
- Added migration scripts to `package.json` for `up`, `down`, and `status` operations.
- Added unit tests covering the tenancy use cases and hierarchy validation.
- Added an integration test covering the tenancy route fallback when the database is disabled.
- Updated the canonical architecture docs to reflect the implemented tenancy slice.

## Source Files Modified

- `package.json`
- `docs/prompt-log.md`
- `docs/architecture/domain-model.md`
- `docs/architecture/entity-relationships.md`
- `docs/architecture/api-contract.md`
- `server/src/modules/tenancy/domain/entities.ts`
- `server/src/modules/tenancy/domain/repositories.ts`
- `server/src/modules/tenancy/application/use-cases.ts`
- `server/src/modules/tenancy/infrastructure/models.ts`
- `server/src/modules/tenancy/infrastructure/mappers.ts`
- `server/src/modules/tenancy/infrastructure/repositories.ts`
- `server/src/modules/tenancy/infrastructure/migrations/001-create-tenancy.ts`
- `server/src/modules/tenancy/presentation/validators.ts`
- `server/src/modules/tenancy/presentation/controllers.ts`
- `server/src/modules/tenancy/presentation/routes.ts`
- `server/src/infrastructure/database/migration-runner.ts`
- `server/tests/unit/tenancy.use-cases.test.ts`
- `server/tests/integration/tenancy.routes.test.ts`
- `docs/prompts/prompt-022-organization-workspace-restaurant-outlet-tenancy-domain.md`

## Backend Domain Implemented

- Organization owns Workspace.
- Workspace owns Restaurant.
- Restaurant owns Outlet.
- Each level has list/get/create/update operations.
- Child creation validates the existence of the parent before persistence.
- Scoped uniqueness is enforced for codes within the parent boundary.

## Clean Architecture Boundaries

- Domain entities and repository contracts stay separate from Sequelize.
- Use cases coordinate parent validation and not-found behavior.
- Infrastructure handles Sequelize models, mappings, and persistence details.
- Presentation handles request validation, request context checks, and HTTP envelopes.

## API Surface Implemented

- `GET /api/v1/organizations`
- `POST /api/v1/organizations`
- `GET /api/v1/organizations/:id`
- `PATCH /api/v1/organizations/:id`
- `GET /api/v1/workspaces`
- `POST /api/v1/workspaces`
- `GET /api/v1/workspaces/:id`
- `PATCH /api/v1/workspaces/:id`
- `GET /api/v1/restaurants`
- `POST /api/v1/restaurants`
- `GET /api/v1/restaurants/:id`
- `PATCH /api/v1/restaurants/:id`
- `GET /api/v1/outlets`
- `POST /api/v1/outlets`
- `GET /api/v1/outlets/:id`
- `PATCH /api/v1/outlets/:id`

## Validation and Error Handling

- Joi schemas reject unknown fields.
- Parent-child context mismatches return `VALIDATION_ERROR`.
- Missing children return `NOT_FOUND`.
- Unique key conflicts map to `RESOURCE_CONFLICT`.

## Testing Implementation

- Added unit coverage for organization, workspace, restaurant, and outlet use cases.
- Verified parent validation for each child entity.
- Verified not-found behavior for missing updates.
- Verified tenancy routes return `503` when the database is not configured.

## Commands Executed

- `npm run server:build`
- `npm run server:test`

## Build Results

- Backend TypeScript build succeeded.
- Backend tests passed.

## Test Results

- 5 backend test suites passed.
- 16 backend tests passed.

## Limitations

- No live PostgreSQL instance was used in this environment.
- End-to-end CRUD against a running database remains to be validated separately.

## Recommended Next Step

Use the new tenancy module as the base for the next business domains, starting with permissions and restaurant administration workflows.