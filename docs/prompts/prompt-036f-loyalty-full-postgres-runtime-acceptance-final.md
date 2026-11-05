# Prompt 036F - Loyalty Full PostgreSQL Runtime Acceptance Closure

## Status

PARTIAL

## PostgreSQL Environment

- PostgreSQL: 18.6
- Host: `localhost`
- Port: `55432`
- Database: `restaurant_loyalty_036f`
- Node: `v24.19.0`
- npm: `11.5.2`

The database was freshly created and was not shared with `restaurant_loyalty_036` or `restaurant_loyalty_036e`.

## Migration Verification

- Initial migration up: passed
- Migration down: passed
- Migration re-up: passed
- Acceptance suite rerun after re-up: 1 suite passed, 8 tests passed
- Final schema: all 13 project migrations applied
- No `sequelize.sync()` used

## Real Order Fixture

The dedicated runtime suite creates the hierarchy and Order through real boundaries:

- Organization: `60000000-0000-4000-8000-000000000001`
- Workspace: `60000000-0000-4000-8000-000000000002`
- Restaurant: `60000000-0000-4000-8000-000000000003`
- Outlet: `60000000-0000-4000-8000-000000000004`
- Customer: `60000000-0000-4000-8000-000000000007`
- Menu: `60000000-0000-4000-8000-000000000008`
- Menu category: `60000000-0000-4000-8000-000000000009`
- Menu item: `60000000-0000-4000-8000-000000000010`
- Unit price: `500.00 USD`
- Primary Order ID: `51f27c76-e135-4590-abee-f96190ae9f3d`
- Order status: `COMPLETED`
- Subtotal: `1000.00`
- Discount: `100.00`
- Tax: `0.00`
- Eligible subtotal: `900.00`
- Loyalty rate: `1.00` point per currency unit
- Expected points: `900`

The Order was created through `POST /api/v1/orders` and transitioned through the real status boundary to `COMPLETED`.

## Sequential Duplicate

The dedicated test called Order earning twice for the same persisted Order and then repeated it concurrently.

- First earning: successful
- Second earning: safely replayed
- EARN rows for the Order: `1`
- Balance mutation: once only
- Lifetime earned mutation: once only

## Same-Order 10-Way Concurrency

- Requests: `10`
- Fulfilled: `10`
- Rejected: `0`
- Financial EARN rows: `1`
- Points effect: `1000`
- Duplicate financial effects: `0`
- Balance chain: valid
- Expected and actual balance effect: `1000`

## Independent Orders

- Persisted eligible Orders: `10`
- Concurrent earning requests: `10`
- Successful earnings: `10`
- EARN rows: `10`
- Expected points: `10000`
- Actual account balance increase: `10000`
- Duplicate Order references: `0`
- Every row satisfied `balanceAfter - balanceBefore = points`

## Concurrent Redemption

The runtime suite seeded 5,000 points and launched ten concurrent 1,500-point redemptions.

- Attempts: `10`
- Accepted: `10`
- Rejected: `0`
- Baseline after seed: `16900`
- Final balance after redemptions: `1900`
- Total redeemed: `15000`
- No-negative-balance result: passed
- Ledger before/after chain: passed
- Lifetime redemption accounting: passed

## Reversal

- Original Order-derived transaction: `bfcade82-4389-49ea-9389-57e06078cd3b`
- Original points: `1000`
- Original balance transition: `3900 -> 4900`
- Reversal transaction: `293bf36d-6b69-414a-b6ad-967a284088ee`
- Reversal points: `-1000`
- Reversal balance transition: `4900 -> 3900`
- Duplicate reversal: safely replayed
- Reversal rows for original: `1`
- Original EARN row: remained unchanged
- Lifetime earned contribution: removed correctly
- Persisted Loyalty audit evidence: present

## Rollback

Real PostgreSQL rollback and recovery passed for all four required operations:

- Account creation: forced failure after account/counter mutation; account, counter, and audit state rolled back; normal account creation recovered.
- Earn: forced database trigger failure during ledger insert; balance, ledger, and audit state rolled back; normal Order earning recovered.
- Redeem: forced database trigger failure during ledger insert; balance, ledger, and audit state rolled back; normal mutations remained possible.
- Adjustment: forced database trigger failure during ledger insert; balance, ledger, and audit state rolled back; normal mutations remained possible.

The production use case now has test-only environment-gated seams for account creation and point mutation. They are active only when `NODE_ENV=test` and are not production APIs.

## Security Matrix

Executed and passed in the dedicated PostgreSQL suite:

- Missing token: rejected with `401`
- Malformed token: rejected with `401`
- Organization/workspace/restaurant client-header overrides: could not widen access; authenticated JWT scope remained authoritative
- Inactive Loyalty program: rejected without balance mutation
- Closed Loyalty account: rejected without balance mutation
- Valid authenticated Order earning: succeeded

Remaining security evidence is not complete for every requested case: inactive user, missing/wrong capability, wrong outlet, wrong tenant token, cross-tenant Customer/Account/Program/Order, inactive Customer, and dedicated normalized-error/no-mutation assertions for each case.

## Audit

Persisted audit evidence was verified for Loyalty transaction activity and rollback state remained free of committed failed-mutation audit records. Full per-action 036F assertions for account lifecycle, reward lifecycle, every rejected security action, actor/context fields, and sanitized metadata were not all executed.

## OpenAPI

Implemented all current Loyalty route declarations in the generated OpenAPI contract and added a dedicated parity test covering:

- program routes
- account read/update/deactivate routes
- transaction list/earn/redeem/adjust routes
- reversal
- Order earning
- reward read/update/deactivate routes

Dedicated parity test: 1 suite passed, 1 test passed.

## Database Integrity

Passed direct PostgreSQL assertions for:

- no negative account balances
- ledger before/after arithmetic
- account balance equals ledger point sum
- lifetime earned totals
- lifetime redeemed totals
- no duplicate Order EARN references
- no orphan Loyalty accounts
- foreign-key-backed Order/customer/account relationships

Final persisted main account snapshot:

- Balance: `3900`
- Lifetime earned: `18900`
- Lifetime redeemed: `15000`

## Tests

- Dedicated 036F PostgreSQL acceptance: 1 suite, 8 tests passed
- Existing Loyalty PostgreSQL runtime: 1 suite, 5 tests passed
- Loyalty unit plus dedicated OpenAPI tests: 2 suites, 6 tests passed
- Full backend regression with runtime-only environment removed: 49 suites passed, 6 skipped, 149 tests passed, 36 skipped, 185 total

## Builds

- Backend typecheck: passed
- Backend build: passed
- Client build: passed with existing bundle-size warnings

## Defects Found

- Added test-only rollback seams for Loyalty account creation and point mutations so transaction rollback can be proven after mutation begins.
- Completed missing Loyalty OpenAPI declarations and added dedicated parity coverage.
- No new production financial defect was found in the 036F PostgreSQL acceptance run.

## Remaining Limitations

The strict gate is not complete because the following requested evidence remains incomplete:

- full HTTP inactive-user and missing/wrong-capability matrix
- wrong-outlet and wrong-tenant authenticated fixtures
- cross-tenant Customer, Account, Program, and Order HTTP cases
- inactive Customer HTTP case
- complete persisted audit assertions for every required action and security failure
- exact actor/context/metadata sanitization assertions across all audit rows
- dedicated Orders, Customers, Payments, and Online Ordering runtime runs as part of this 036F command set

## Final Assessment

PARTIAL

The real Orders application boundary, PostgreSQL financial concurrency, redemption, reversal, rollback, integrity, and OpenAPI slices are now implemented and passing. 036F cannot be marked `COMPLETE` under its strict rule until the remaining security and audit matrix evidence is executed.
