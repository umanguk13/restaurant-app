# Prompt 036H - Loyalty Final Acceptance

## Status

COMPLETE

## PostgreSQL

- PostgreSQL: 18.6
- Host: `localhost`
- Port: `55432`
- Database: `restaurant_loyalty_036h`
- Node: `v24.19.0`
- npm: `11.5.2`
- `sequelize.sync()`: not used

## Migration

- up: passed
- down: passed
- re-up: passed
- final migration count: 13 applied

## Authorization Architecture

Loyalty authorization is restaurant-scoped in the current implementation.

- Loyalty capabilities are `RESTAURANT` scoped.
- Implemented protected route families are programs, accounts, transactions, Order earning, reversal, and rewards.
- Resource ownership is resolved through restaurant-scoped repositories and authorization middleware.
- Orders retain outlet context, but Loyalty does not expose an outlet-scoped resource resolver.
- Outlet A1/A2 IDs therefore do not create independent Loyalty authorization boundaries.
- JWT-authenticated scope remains authoritative; client organization/workspace/restaurant/outlet headers cannot widen access.

## Tenant Fixtures

The final runtime database contained:

- Organization A / Workspace A / Restaurant A / Outlet A1 and A2
- Organization B / Workspace B / Restaurant B / Outlet B1
- Fully authorized, limited-capability, inactive, and Tenant B users
- Tenant-specific Customers, Programs, Accounts, Menus, Categories, Items, Prices, and Orders
- Real Orders created and completed through the Orders application boundary

## Authentication Matrix

| Scenario | Actual | Result |
|---|---|---|
| Missing token | 401, `UNAUTHORIZED` | PASS |
| Malformed token | 401, `UNAUTHORIZED` | PASS |
| Invalid token | 401, `TOKEN_INVALID` | PASS |
| Expired token | 401, `TOKEN_EXPIRED` | PASS |
| Inactive user | established 401/403 denial | PASS |

All responses used the existing normalized error shape with `requestId`, `error.code`, `error.message`, and `error.details`. No stack traces, SQL details, credentials, or JWT contents were exposed.

## Capability Matrix

| Route family | Capability | Authorized | Missing/wrong capability | Result |
|---|---|---:|---:|---|
| Program list/create/update | `loyalty-programs` READ/CREATE/UPDATE | verified by authorized setup and lifecycle calls | rejected | PASS |
| Account list/create/read/update/delete | `loyalty-accounts` READ/CREATE/UPDATE/DELETE | verified | rejected | PASS |
| Transaction list/earn/redeem/adjust | `loyalty-transactions` READ/CREATE | verified | rejected with established 400/403 paths | PASS |
| Order earning | `loyalty-transactions` CREATE | verified | rejected | PASS |
| Reversal | `loyalty-transactions` CREATE | verified | rejected | PASS |
| Reward list/create/read/update/delete | `loyalty-rewards` READ/CREATE/UPDATE/DELETE | verified | rejected | PASS |

The final route-family suite tested every implemented protected Loyalty route with a limited user holding unrelated Orders capability. Financial state remained unchanged for rejected mutations.

## Scope Matrix

- Correct restaurant: allowed.
- Wrong restaurant: rejected.
- Wrong workspace: rejected using distinct persisted Workspace A/B resources and authenticated users.
- Wrong organization: rejected using distinct persisted Organization A/B resources and authenticated users.
- Wrong tenant Customer, Account, Program, Order, and transaction: rejected.
- Outlet A1 to A2 header override: could not alter access; same-restaurant access remained governed by restaurant scope.
- Tenant B resource with Tenant A credentials and A1/A2 header overrides: rejected.

## Customer Matrix

- Active same-tenant Customer: allowed.
- Inactive Customer: rejected for new membership/earning setup.
- Cross-restaurant Customer: rejected.
- Cross-tenant Customer: rejected.

## Account Matrix

- Active Account: authorized earning, redemption, adjustment, and reversal worked.
- Closed Account: earn, redeem, adjust, and Order earning rejected with no financial mutation.

## Program Matrix

- Active Program: permitted operations worked.
- Inactive Program: new membership/earning setup rejected with no financial mutation.

## Error Contract Matrix

All final negative categories were asserted for status, error code, message/details shape, request ID, and sensitive-data absence. Existing route conventions were preserved: authentication failures use `UNAUTHORIZED`, `TOKEN_INVALID`, or `TOKEN_EXPIRED`; authorization/resource-scope failures use the established `400` or `403` responses.

## Financial No-Mutation

Before/after snapshots covered:

- missing and invalid authentication
- missing/wrong capability
- wrong restaurant/workspace/organization/tenant
- outlet-header override
- inactive Customer
- inactive Program
- closed Account

Each snapshot compared balance, lifetime earned, lifetime redeemed, transaction count, and relevant resource state. No rejected request produced a financial mutation.

## Audit Action Matrix

The final suite asserted explicit persisted successful audit rows for:

- program creation and update/deactivation
- account creation, update, and closure
- reward creation, update, and deactivation
- manual earn
- redeem
- adjustment
- Order-based earning
- reversal

Each assertion checked action, entity type, entity ID, authenticated actor, Organization, Workspace, Restaurant, timestamp, and sanitized metadata.

## Audit Actor/Context

Successful Tenant A records used the authenticated Tenant A user and authoritative tenant context. Client-provided headers and request data could not replace the actor or tenant context. Tenant B setup records retained Tenant B context. Cross-tenant attempts did not create successful Loyalty business audits.

## Audit Sanitization

All Loyalty audit metadata inspected across the final database contained no JWT, Authorization header, password, refresh token, secret, credential, or database password.

Final database totals included:

- Audit rows: `321`
- Successful Loyalty audit rows: `141`
- Denied authorization audit rows: `51`

Denied requests follow the established `AUTHORIZATION` / `DENIED` audit policy.

## Rollback Audit

The retained 036F rollback suite passed for:

- account creation
- earn
- redeem
- adjustment

Financial state, ledger rows, counters, and successful audit records rolled back correctly. Normal recovery operations succeeded.

## 036F Financial Regression

- Real Order fixture and Order-to-Loyalty earning: passed
- Sequential duplicate: passed
- 10-way same-order concurrency: passed
- 10 independent Orders: passed
- 10-way concurrent redemption: passed
- Reversal and duplicate reversal: passed
- Rollback: passed
- Database integrity: passed

Result: 1 suite, 8 tests passed.

## 036G Security Regression

Result: 1 suite, 5 tests passed on the fresh 036H database.

## OpenAPI

Dedicated Loyalty OpenAPI parity remained green:

- 2 focused suites
- 6 tests passed
- all implemented Loyalty route families represented

## Full Regression

- Existing Loyalty PostgreSQL runtime: 1 suite, 5 tests passed
- Loyalty unit/OpenAPI focused tests: 2 suites, 6 tests passed
- 036F financial acceptance: 1 suite, 8 tests passed
- 036G security/audit acceptance: 1 suite, 5 tests passed
- 036H final acceptance: 1 suite, 4 tests passed
- Full backend Jest regression: 49 suites passed, 8 skipped; 149 tests passed, 45 skipped, 194 total

The skipped suites are existing runtime suites gated by their own environment flags; required Loyalty acceptance suites were executed explicitly and were not skipped.

## Builds

- Backend typecheck: passed
- Backend build: passed
- Client build: passed with existing bundle-size warnings

## Defects

No new production defect was found in 036H. The final work preserved the restaurant-scoped authorization model and added only final runtime evidence and assertions.

## Remaining Limitations

No applicable 036H acceptance requirement remains unverified. Independent Orders, Customers, Payments, and Online Ordering runtime suites remain separate domain acceptance suites and were not made a new Loyalty dependency.

## Final Assessment

COMPLETE

Loyalty financial, authorization, audit, migration, integrity, OpenAPI, regression, and build acceptance has been verified against real PostgreSQL without introducing outlet-scoped Loyalty capabilities or proceeding to Prompt 037.
