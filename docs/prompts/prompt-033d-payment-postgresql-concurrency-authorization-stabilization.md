# Prompt 033D - Payment PostgreSQL Concurrency & Authorization Stabilization

Status: PARTIAL

## Scope

- Stabilize live PostgreSQL payment authorization assertions using the real auth and authorization stack.
- Verify concurrent payment-number generation under PostgreSQL using the existing payment counter design.
- Preserve the payment module architecture, idempotency behavior, and frontend state.

## Completed

- Converted the payment counter allocation to the same atomic PostgreSQL upsert pattern already used by orders and kitchen.
- Added live PostgreSQL authorization cases for:
  - missing bearer token
  - missing capability
  - inactive user
  - workspace-scoped inheritance
  - wrong outlet scope
  - wrong tenant scope
  - idempotency authorization ordering
- Expanded the live PostgreSQL harness to create separate workspace-scoped and cross-tenant identities for the payment authorization checks.
- Increased the scratch PostgreSQL pool for the live verification database so the test harness could support heavier concurrent request load.
- Made the payment preflight lookups transaction-aware to reduce extra connection churn during payment creation.
- Verified the standard backend suite and client build still pass after the payments changes.

## Current Blocker

- The live PostgreSQL concurrent numbering verification still does not complete cleanly under the current harness budget and needs further investigation before it can be marked fully verified.

## Validation Results

- `npm run server:test` passed: 1 skipped, 42 passed, 42 of 43 suites.
- `npm run build:client` passed with existing bundle-size warnings.
- Live focused PostgreSQL concurrency runs were exercised against the scratch database, but the 10-way numbering case still did not complete cleanly enough to claim full runtime verification.

## Notes

- The repository should still be treated as PARTIAL for this checkpoint.
- The live verification now distinguishes production behavior from harness limitations more clearly, but the concurrent numbering path still needs a follow-up pass.