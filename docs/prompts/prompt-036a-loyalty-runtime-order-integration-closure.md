# Prompt 036A — Loyalty Runtime, Order Integration & Ledger Closure

## Status

PARTIAL

## Runtime Environment

- PostgreSQL 18.6
- Host: localhost
- Port: 55432
- Scratch database: `restaurant_loyalty_036`
- Runtime flag: `LOYALTY_RUNTIME=1`
- No credentials committed

## Completed Closure Work

- Added transaction type/reference filtering to the Loyalty ledger read repository.
- Added PostgreSQL duplicate-reversal lookup foundation.
- Added a test-environment-only mutation failure gate design point in the Loyalty mutation path.
- Added real runtime coverage for account creation, server numbering, Customer/program tenant validation, integer earn/redeem balances, cross-tenant account access, and 10 concurrent account creations.
- Added Loyalty migration/schema/OpenAPI/unit/runtime coverage.
- Preserved Customer identity, guest ordering, and no Loyalty auto-registration.

## Migration

- Up: passed
- Down: passed
- Re-up: passed
- Migration 013 applied
- Loyalty tables: programs, accounts, transactions, rewards, account counters
- PostgreSQL indexes and uniqueness constraints inspected

## Runtime Evidence

- Programs persisted: 1
- Accounts persisted: 11
- Ledger transactions persisted: 2
- Minimum account balance: 0
- Duplicate account numbers: 0
- 10 concurrent account creations: 10 successful, 10 unique account numbers
- Cross-tenant Customer/program relationship: rejected
- Cross-tenant account read: rejected
- Client restaurant override: rejected
- Earn/redeem ledger balances: verified

## Ledger Rules

- EARN and adjustment credits are positive.
- REDEEM and adjustment debits are negative.
- Balance before/after values are persisted per transaction.
- Account row locking is used for balance mutation.
- Order earning uniqueness is database-protected by the order reference index.
- Customer/order integration uses the existing Orders repository boundary; no order calculation duplication was added.

## Tests

- Loyalty unit suite: 3 passed
- Loyalty runtime suite: 4 passed
- Full regression before closure edits: 48 suites passed, 5 skipped; 146 tests passed, 27 skipped
- Backend typecheck: passed
- Backend build: passed
- Client build: passed with existing budget warnings

## Remaining Limitations

The following Prompt 036A requirements remain unverified or incomplete:

- No real persisted completed Order fixture and end-to-end order earning test.
- No concurrent same-order earning runtime test.
- No concurrent independent-order earning runtime test.
- No concurrent redemption runtime test.
- No public reversal API or completed reversal runtime test.
- Account/reward update and full deactivate HTTP surfaces are incomplete.
- Rollback failure injection was not completed for account creation, earn, redeem, and adjustment.
- Loyalty-specific invalid/expired/inactive-user and missing-capability HTTP matrix remains incomplete.
- Reward update/deactivate OpenAPI parity is incomplete.

## Defects Found

No new production defect was confirmed during the 036A closure pass. Remaining items are implementation/verification gaps listed above.

## Files Changed

- `server/src/modules/loyalty/domain/repositories.ts`
- `server/src/modules/loyalty/infrastructure/repositories.ts`
- `server/src/modules/loyalty/presentation/validators.ts`
- `server/src/modules/loyalty/presentation/controllers.ts`
- `server/src/modules/loyalty/presentation/routes.ts`
- `server/src/modules/loyalty/infrastructure/models.ts`
- `server/src/modules/loyalty/infrastructure/migrations/013-create-loyalty.ts`
- `server/src/modules/loyalty/application/use-cases.ts`
- `server/src/modules/loyalty/index.ts`
- `server/src/infrastructure/database/model-bootstrap.ts`
- `server/src/infrastructure/database/migration-runner.ts`
- `server/src/modules/access/domain/entities.ts`
- `server/src/modules/access/domain/capabilities.ts`
- `server/src/routes/index.ts`
- `server/src/infrastructure/openapi/openapi.ts`
- `server/src/infrastructure/openapi/loyalty.openapi.ts`
- `server/tests/unit/loyalty.use-cases.test.ts`
- `server/tests/integration/loyalty.postgres.runtime.test.ts`
- `docs/architecture/loyalty.md`
- `docs/prompts/prompt-036-loyalty-customer-retention-backend-foundation.md`
- `docs/prompts/prompt-036a-loyalty-runtime-order-integration-closure.md`
- `docs/prompt-log.md`

## Final Assessment

PARTIAL
