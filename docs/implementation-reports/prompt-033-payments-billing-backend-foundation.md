# Prompt 033 - Payments, Billing & Settlement Backend Foundation

## Status

COMPLETE

## Scope

- Add an internal payments and billing backend foundation.
- Reuse the existing auth, authorization, audit, idempotency, Sequelize, and OpenAPI patterns.
- Keep payment processing independent from external gateways for now.
- Do not modify inventory behavior as part of this prompt.

## Changes Made

- Added a new payments clean-architecture module under `server/src/modules/payments/`.
- Implemented payment lifecycle commands, refund lifecycle commands, payment status history, payment allocations, numbering counters, and idempotency handling.
- Added payments-specific Sequelize models and migration tables for payments, refunds, histories, allocations, counters, and idempotency keys.
- Registered payments and refunds in the shared access-control permission catalog and audit action/domain catalogs.
- Wired payments into database model bootstrap, main route composition, and the shared OpenAPI builder.
- Added payments validation, controller, and router layers.
- Added focused payments tests for use cases, OpenAPI parity, permission catalog coverage, and DB-disabled route fallback.

## Validation

Focused payments test slice:
- Command: `npx jest --config server/jest.config.cjs server/tests/unit/payments.use-cases.test.ts server/tests/unit/openapi.payments.test.ts server/tests/unit/access.permissions.test.ts server/tests/integration/payments.routes.test.ts --runInBand`
- Result: 4 suites passed, 5 tests passed, 0 failed

Backend build:
- Command: `npm run server:build`
- Result: passed

Full backend test suite:
- Command: `npm run server:test`
- Result: 41 suites passed, 113 tests passed, 0 failed

## Remaining Gaps

- External payment gateway integration is intentionally deferred.
- Accounting and settlement posting are intentionally deferred.
- Live PostgreSQL runtime verification was not available in this workspace.

## Files Changed

- [server/src/modules/payments/application/services.ts](../../server/src/modules/payments/application/services.ts)
- [server/src/modules/payments/application/use-cases.ts](../../server/src/modules/payments/application/use-cases.ts)
- [server/src/modules/payments/domain/entities.ts](../../server/src/modules/payments/domain/entities.ts)
- [server/src/modules/payments/domain/repositories.ts](../../server/src/modules/payments/domain/repositories.ts)
- [server/src/modules/payments/infrastructure/migrations/011-create-payments.ts](../../server/src/modules/payments/infrastructure/migrations/011-create-payments.ts)
- [server/src/modules/payments/infrastructure/models.ts](../../server/src/modules/payments/infrastructure/models.ts)
- [server/src/modules/payments/infrastructure/repositories.ts](../../server/src/modules/payments/infrastructure/repositories.ts)
- [server/src/modules/payments/presentation/controllers.ts](../../server/src/modules/payments/presentation/controllers.ts)
- [server/src/modules/payments/presentation/routes.ts](../../server/src/modules/payments/presentation/routes.ts)
- [server/src/modules/payments/presentation/validators.ts](../../server/src/modules/payments/presentation/validators.ts)
- [server/src/infrastructure/database/model-bootstrap.ts](../../server/src/infrastructure/database/model-bootstrap.ts)
- [server/src/infrastructure/openapi/openapi.ts](../../server/src/infrastructure/openapi/openapi.ts)
- [server/src/infrastructure/openapi/payments.openapi.ts](../../server/src/infrastructure/openapi/payments.openapi.ts)
- [server/src/modules/access/domain/capabilities.ts](../../server/src/modules/access/domain/capabilities.ts)
- [server/src/modules/access/domain/entities.ts](../../server/src/modules/access/domain/entities.ts)
- [server/src/modules/access/presentation/validators.ts](../../server/src/modules/access/presentation/validators.ts)
- [server/src/modules/audit/domain/entities.ts](../../server/src/modules/audit/domain/entities.ts)
- [server/src/modules/audit/presentation/validators.ts](../../server/src/modules/audit/presentation/validators.ts)
- [server/src/routes/index.ts](../../server/src/routes/index.ts)
- [docs/prompt-log.md](../../docs/prompt-log.md)