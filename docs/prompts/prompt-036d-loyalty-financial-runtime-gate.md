# Prompt 036D - Loyalty Financial Runtime Gate

## Status

PARTIAL

## Scope

This prompt continued the Loyalty closure work with emphasis on financial correctness and real PostgreSQL runtime evidence. It did not expand the Loyalty domain or proceed to the next business domain.

Required evidence included persisted Order-to-Loyalty earning, duplicate protection, concurrent earning, concurrent redemption, reversal behavior, rollback behavior, and direct database assertions.

## Implemented Changes

- Corrected order-earning arithmetic in `server/src/modules/loyalty/application/use-cases.ts` so points are calculated from the eligible subtotal after discount and before tax without the previous extra factor-of-100 reduction.
- Corrected reversal accounting so reversing an earning or redemption removes the original contribution from lifetime totals rather than adding a second mutation in the wrong direction.
- Added focused unit regression coverage for order earning and reversal lifetime accounting in `server/tests/unit/loyalty.use-cases.test.ts`.

## Validation Results

Focused Loyalty unit validation passed against the updated implementation:

- Test suite: 1 passed
- Tests: 5 passed
- Command: `npx jest --config server/jest.config.cjs --runInBand --runTestsByPath server/tests/unit/loyalty.use-cases.test.ts --silent`

The local PostgreSQL server was reachable on `localhost:55432` as the `postgres` user.

## PostgreSQL Runtime Result

The Loyalty PostgreSQL HTTP runtime suite was attempted with `LOYALTY_RUNTIME=1`, but the run was blocked before business assertions because the scratch database contained fixture rows from an earlier execution. The fixed fixture UUIDs caused a primary-key violation while inserting the organizations.

Observed failure:

- `id must be unique`
- fixture organization ID: `30000000-0000-4000-8000-000000000001`

This is a test-environment/database-state failure, not evidence that the full 036D financial scenarios passed.

## Acceptance Criteria Still Unverified

The following strict runtime proofs were not completed in this prompt:

- persisted Order fixture created through the existing Orders domain
- sequential same-order duplicate protection with direct PostgreSQL assertions
- 10-way same-order earning concurrency
- 10-way independent-order earning concurrency
- 10-way concurrent redemption
- reversal API and immutable ledger verification under PostgreSQL
- duplicate reversal rejection or replay behavior under PostgreSQL
- rollback injection for account creation, earn, redeem, and adjustment
- complete authorization, audit, OpenAPI, and full regression closure matrix

## Final Assessment

PARTIAL

The focused financial regressions are corrected and unit-tested, but the strict 036D gate remains incomplete until the runtime suite executes against a clean migrated PostgreSQL database and proves every required financial scenario with persisted assertions.
