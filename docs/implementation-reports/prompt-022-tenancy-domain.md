# Prompt 022 - Organization, Workspace, Restaurant & Outlet Tenancy Domain

**Status:** COMPLETE

## Summary

Prompt 022 implemented the first real backend business domain for the platform: the nested tenancy hierarchy of Organization -> Workspace -> Restaurant -> Outlet. The work stays within the Clean Architecture boundaries established in Prompt 021 and uses the canonical contract from Prompt 020 as the naming and transport baseline.

## Files created

- `server/src/modules/tenancy/domain/entities.ts`
- `server/src/modules/tenancy/domain/repositories.ts`
- `server/src/modules/tenancy/application/use-cases.ts`
- `server/src/modules/tenancy/infrastructure/mappers.ts`
- `server/src/modules/tenancy/infrastructure/models.ts`
- `server/src/modules/tenancy/infrastructure/repositories.ts`
- `server/src/modules/tenancy/infrastructure/migrations/001-create-tenancy.ts`
- `server/src/modules/tenancy/presentation/validators.ts`
- `server/src/modules/tenancy/presentation/controllers.ts`
- `server/src/modules/tenancy/presentation/routes.ts`
- `server/tests/unit/tenancy.use-cases.test.ts`
- `server/tests/integration/tenancy.routes.test.ts`
- `docs/prompts/prompt-022-organization-workspace-restaurant-outlet-tenancy-domain.md`
- `docs/implementation-reports/prompt-022-tenancy-domain.md`

## Files modified

- `package.json`
- `docs/prompt-log.md`
- `docs/architecture/domain-model.md`
- `docs/architecture/entity-relationships.md`
- `docs/architecture/api-contract.md`
- `server/src/infrastructure/database/migration-runner.ts`

## What was implemented

- Canonical tenancy entities for Organization, Workspace, Restaurant, and Outlet.
- Repository contracts for each tenancy entity.
- Use cases for create/get/list/update on every tenancy resource.
- Parent-existence validation before creating child entities.
- Sequelize models with scoped unique constraints and paranoid soft delete support.
- Sequelize repository implementations with scoped list, find, create, and update operations.
- Migration runner support and a tenancy migration file for the four tables.
- Joi validators and Express controllers/routes for the tenancy API.
- A graceful fallback that returns `503` when the backend is started without a configured database.

## Validation results

- `npm run server:build` passed.
- `npm run server:test` passed.

## Test coverage added

- Organization create/get/update flow.
- Workspace creation parent validation.
- Restaurant creation parent validation.
- Outlet creation parent validation.
- Missing-record update behavior.
- Tenancy route fallback when the database is disabled.

## Known limitations

- No live PostgreSQL integration run was available in this environment.
- The tenancy CRUD endpoints have not yet been exercised against a real database instance here.

## Next step

Use the tenancy module as the base for the next platform domain work, especially permissions and scope-aware administration features.
