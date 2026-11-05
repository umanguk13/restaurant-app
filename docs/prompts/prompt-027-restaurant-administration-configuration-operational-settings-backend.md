# Prompt 027 - Restaurant Administration, Configuration & Operational Settings Backend

## Status

COMPLETE

## Scope

Add a backend restaurant administration and operational settings domain that preserves the existing tenancy hierarchy, reuses the authorization and audit layers, and exposes scoped settings APIs for restaurant and outlet configuration.

## Completed

- Added a new `server/src/modules/restaurant-admin/` backend module with domain, application, infrastructure, and presentation layers.
- Added singleton settings resources for restaurant settings, outlet settings, and restaurant notification settings.
- Added scoped capability support for the new `settings` permission domain.
- Added Sequelize models, migrations, repositories, controllers, routes, and validators for the settings module.
- Wired the new module into application model bootstrap, migration runner, and API routing.
- Added OpenAPI coverage for restaurant and outlet settings endpoints and their response schemas.
- Added focused unit and integration tests for the new settings use cases, contract, and database-unavailable route behavior.

## Verification

- Verified `npm run server:build` passes.
- Verified `npm run server:test` passes.
- Verified the existing audit OpenAPI test still passes after extending the API spec.

## Remaining Gaps

- Live PostgreSQL migration execution was not performed in this environment.
- The frontend client was not wired to the new settings endpoints in this prompt.

## Notes

- The new settings domain is best-effort with the existing audit pattern and does not replace tenancy.
- No unrelated backend domains were refactored as part of this prompt.