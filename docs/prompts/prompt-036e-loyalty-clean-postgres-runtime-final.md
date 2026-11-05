# Prompt 036E - Loyalty Clean PostgreSQL Runtime Final

## Status

PARTIAL

## PostgreSQL Environment

- PostgreSQL: 18.6
- Host: `localhost`
- Port: `55432`
- Database: `restaurant_loyalty_036e`
- User: `postgres`
- Node: `v24.19.0`
- npm: `11.5.2`

The database was newly created for this run. The previous `restaurant_loyalty_036` database was not reused.

## Migration

Migration-driven schema execution completed:

- up: passed
- down: passed
- re-up: passed
- final migration status: all 13 project migrations applied

Direct schema verification found the required `organizations`, `outlets`, `customers`, `orders`, `loyalty_programs`, `loyalty_accounts`, `loyalty_transactions`, and `loyalty_rewards` tables.

No `sequelize.sync()` was used.

## Real Order Fixture

Not executed. The existing Loyalty PostgreSQL runtime suite does not create Orders through the Orders application boundary. Its fixture creates tenancy, access, and Customer/Loyalty records, but no Outlet, Catalog/Menu Item, or persisted Order fixture.

Therefore there is no valid Order ID, Outlet ID, subtotal, discount, tax, eligible amount, or Order-derived points result to report.

## Sequential Duplicate

Not executed for a persisted Order. The existing suite does not call Loyalty order earning against an Order.

## Same-Order 10-Way Concurrency

Not executed. No real persisted Order earning fixture or 10-way test exists in the current runtime suite.

## Independent Orders

Not executed. No 10-order persisted Orders scenario exists in the current runtime suite.

## Concurrent Redemption

Not executed as the required 10-way `Promise.allSettled` financial acceptance scenario. The existing runtime suite verifies only one ordinary redemption after a manual earn.

## Reversal

The reversal production path and 036D unit regression are present, but the required real PostgreSQL reversal acceptance scenario was not executed. There is no verified original Order-derived EARN, reversal row, duplicate reversal replay, or PostgreSQL lifetime-accounting assertion from this run.

## Rollback

Not executed for Loyalty account creation, earn, redeem, or adjustment. No production failure seam was added or changed in 036E.

## Security

The existing backend regression passed, but the complete 036E Loyalty HTTP authorization matrix was not executed as a dedicated PostgreSQL runtime scenario. Missing-token, malformed/expired-token, inactive-user, capability, tenant, account-state, and client-override coverage therefore remains unproven for this prompt.

## Audit

The existing Loyalty mutation audit wiring remains in place. A complete persisted 036E audit assertion set for account lifecycle, earn, redeem, adjustment, reversal, reward lifecycle, and rejected security actions was not executed.

## OpenAPI

The backend regression passed, including the repository's existing OpenAPI tests. A dedicated 036E parity check covering every implemented Loyalty endpoint, order earning, reversal, lifecycle routes, and transaction filters was not executed.

## Tests

- Existing Loyalty PostgreSQL HTTP runtime: 1 suite passed, 5 tests passed
- Loyalty unit suite: 1 suite passed, 5 tests passed
- Full backend Jest regression: 51 suites passed, 2 skipped, 158 tests passed, 18 skipped, 176 total

The clean Loyalty runtime command used `LOYALTY_RUNTIME=1` against `restaurant_loyalty_036e`.

## Builds

- Backend typecheck: passed with `npx tsc -p server/tsconfig.json --noEmit`
- Backend build: passed with `npm run server:build`
- Client build: passed with `npm run build:client`
- Client build emitted existing bundle-size warnings

## Defects Found

No new production defect was found during the clean 036E runtime execution.

The two real defects identified and fixed in 036D remain covered:

1. Order earning point arithmetic was corrected to calculate from discounted subtotal before tax.
2. Reversal lifetime accounting was corrected so the original lifetime contribution is removed rather than incorrectly increased.

## Remaining Limitations

The following required 036E acceptance scenarios remain unexecuted:

- real Orders application-boundary fixture
- persisted Order-to-Loyalty earning assertions
- sequential same-order duplicate proof
- 10-way same-order concurrency
- 10 independent Order concurrency
- 10 concurrent redemptions
- PostgreSQL reversal and duplicate-reversal proof
- rollback failure injection and recovery for account, earn, redeem, and adjustment
- complete dedicated Loyalty security matrix
- complete persisted audit verification
- dedicated final Loyalty OpenAPI parity check

## Final Assessment

PARTIAL

The clean isolated PostgreSQL environment was successfully created and migration/runtime smoke validation passed. The strict 036E financial acceptance gate is not complete because the repository's existing runtime suite does not contain the required persisted Order, concurrency, redemption, reversal, rollback, security, and audit scenarios.
