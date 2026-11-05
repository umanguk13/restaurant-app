# Prompt 033B - Payment Authorization Matrix & Persistence Verification

## Status

PARTIAL

## 1. Existing Implementation Reviewed

Reviewed the existing payments module under `server/src/modules/payments/`, along with the authentication middleware, authorization middleware, capability catalog, audit service, idempotency implementation, Sequelize models, migration `011-create-payments.ts`, and the current payments route and use-case tests.

## 2. Authorization Matrix Tested

Route-level authorization coverage was verified for the implemented payment and refund surface using the real authentication and authorization middleware:

- Payment read
- Payment create
- Payment capture
- Payment cancel
- Refund create
- Refund read
- Cross-outlet denial
- Cross-restaurant denial
- Inactive user denial
- Missing authentication denial

## 3. Scope Inheritance Verification

Verified that a higher-level workspace-scoped payment-read permission can access an outlet-scoped payment resource within the same workspace, matching the current authorization contract.

## 4. Idempotency Authorization-Bypass Verification

Verified that an unauthorized replay with the same idempotency key does not bypass authentication or authorization. The second request is rejected before the idempotent route handler executes.

## 5. Capability Naming Note

The current codebase uses `refunds.*` capability codes for refund routes rather than `payments.refund.*`. The route-level tests and authorization checks follow the existing naming and scope model, as requested.

## 6. PostgreSQL Availability

PostgreSQL NOT VERIFIED.

No `psql`, `pg_isready`, or `docker` command was available in this environment, so live database verification could not be executed.

## 7. Migration Verification

Static migration review confirmed:

- `server/src/modules/payments/infrastructure/migrations/011-create-payments.ts` exists
- the migration defines `up` and `down`
- there is no `sequelize.sync()` usage in the server source tree
- the payment, refund, counter, and idempotency tables are defined in the migration

## 8. Real DB Payment Flow

NOT VERIFIED.

## 9. Real DB Refund Flow

NOT VERIFIED.

## 10. Rollback Verification

NOT VERIFIED.

## 11. Real DB Idempotency Verification

NOT VERIFIED.

## 12. Numbering Verification

Static verification confirms the payments module uses counter-backed numbering in code. Live uniqueness and concurrency behavior were not tested without PostgreSQL.

## 13. OpenAPI Verification

Focused OpenAPI parity tests pass for the implemented routes:

- `GET /api/v1/payments`
- `POST /api/v1/payments`
- `GET /api/v1/payments/:id`
- `POST /api/v1/payments/:id/transition`
- `POST /api/v1/payments/:id/capture`
- `POST /api/v1/payments/:id/cancel`
- `GET /api/v1/payments/:id/status-history`
- `GET /api/v1/payments/refunds`
- `POST /api/v1/payments/refunds`
- `GET /api/v1/payments/refunds/:id`
- `POST /api/v1/payments/refunds/:id/process`
- `POST /api/v1/payments/refunds/:id/cancel`

## 14. Focused Test Count

- 5 suites passed
- 27 tests passed
- 0 failures

## 15. Full Backend Test Count

- 42 suites passed
- 135 tests passed
- 0 failures

## 16. Backend Build Result

- `npm run server:build` passed

## 17. Client Build Result

- `npm run build:client` passed with existing bundle-budget warnings

## 18. Known Limitations

- PostgreSQL live verification was not possible in this environment.
- Transaction rollback, numbering concurrency, and real idempotency replay behavior remain unverified against a live PostgreSQL instance.
- Refund capability codes currently use the existing `refunds.*` naming in the implementation, not a separate `payments.refund.*` namespace.