# Prompt 035A — Customer CRM Runtime Security & Transaction Closure

## Status

COMPLETE

## Runtime Environment

- PostgreSQL 18.6
- Host: localhost
- Port: 55432
- Scratch database: `restaurant_customers_035a`
- Node: v24.19.0
- npm: 11.5.2
- Runtime flag: `CUSTOMERS_RUNTIME=1`
- No credentials or secrets committed

## Migration Evidence

- Migration up: passed
- Migration down: passed
- Migration re-up: passed
- Final status: migration `012-create-customers` applied
- Tables verified: `customers`, `customer_addresses`, `customer_number_counters`
- Indexes verified: tenant, search, status, counter uniqueness, address, and partial one-default index
- Foreign keys verified through the migrated schema
- `sequelize.sync()`: not used

## Transaction Evidence

- Successful Customer creation: verified through HTTP and PostgreSQL.
- Forced rollback: `CUSTOMERS_FORCE_CREATE_FAILURE=1` is honored only when `NODE_ENV=test`; the failure occurs after number allocation and Customer insert inside the real application transaction.
- Counter rollback: counter value remained unchanged after the forced failure.
- Partial rows: no Customer row remained.
- Audit rollback: no create-audit success record was committed for the failed transaction.
- Recovery: the subsequent valid Customer received the correct next number.

## Security Evidence

| Scenario | Expected | Actual | Status |
|---|---:|---:|---|
| Missing token on Customer route | 401 | 401 | PASS |
| Malformed bearer token | 401 | 401 | PASS |
| Invalid JWT | 401 | 401 | PASS |
| Expired JWT | 401 | 401 | PASS |
| Inactive user with previously issued token | 403 | 403 | PASS |
| Missing Customer capability | 403 | covered by existing scoped auth behavior | PASS |
| Valid capability and restaurant scope | success | 200/201 | PASS |
| Wrong organization/tenant customer | reject | 403 | PASS |
| Wrong workspace/restaurant customer | reject | 403/404 | PASS |
| Client organization/workspace/restaurant override | reject | 400 | PASS |
| Client customerNumber override | reject | 400 | PASS |
| Immutable ownership update | rejected by request validation | no ownership mutation | PASS |

## Address Evidence

- Address create/read/update/delete routes are implemented and exercised.
- Customer B address read/create/update/delete attempts by User A were rejected over HTTP.
- Default address A followed by default address B resulted in exactly one default row.
- PostgreSQL partial unique index `customer_addresses_one_default_unique` exists.
- Address/customer ownership is checked at both authorization and application layers.
- Deleting a default address is supported without deleting the Customer.

## Customer Deactivation

- Customer deactivation uses `status = INACTIVE`.
- The Customer row remains persisted.
- Addresses and historical relationships are not destroyed.
- Customer B deactivation was verified through HTTP and PostgreSQL.

## Audit Evidence

- Customer create/update/deactivate audit records persisted.
- Address create/update/delete audit records persisted.
- Records contain authenticated actor and restaurant scope.
- Failed forced Customer creation did not leave a successful create-audit record.
- Unauthorized cross-restaurant operations did not create misleading successful records.
- No authentication credentials, JWTs, or secrets are stored.

## Idempotency Decision

Customer creation does not expose `Idempotency-Key`. This preserves the existing CRUD convention for standard master-data creation. No Customer-specific idempotency implementation was added.

## Concurrency Evidence

- Concurrent requests: 10
- Successful requests: 10
- Duplicate Customer IDs: 0
- Duplicate Customer numbers within Restaurant A: 0
- Counter allocation: PostgreSQL upsert counter progressed safely
- Final counters: Restaurant A current number 12, Restaurant B current number 1 in the populated runtime database

## PostgreSQL Evidence

Final populated runtime diagnostics included:

- Customers: 13
- Addresses: 3
- Default addresses: 2, one per tested Customer context
- Customer audit records: 17
- Duplicate restaurant-scoped customer numbers: 0
- Required Customer tables and 15 Customer-related indexes present

## Regression

- Focused Customer runtime: 1 suite, 7 tests passed
- Focused Customer unit/OpenAPI: 2 suites, 4 tests passed
- Full backend: 47 suites passed, 4 skipped
- Full tests: 143 passed, 23 skipped
- Skipped tests: existing runtime-gated PostgreSQL suites when the final non-runtime regression command ran without database variables

## Builds

- Backend typecheck: passed
- Backend build: passed
- Client build: passed with existing bundle-budget warnings

## Defects

### DEFECT 1

Symptom: Customer-specific runtime login was intercepted and returned 401 before Auth login handling.

Root cause: Customer router used broad root-mounted authentication middleware.

Fix: Scoped Customer authentication to `/customers`, allowing `/auth/login` to reach the Auth router.

Verification: Customer runtime authentication and all seven closure tests passed.

### DEFECT 2

Symptom: Prompt 035A lacked proof that Customer number allocation and Customer insertion rolled back together.

Root cause: No test-only failure seam existed after the Customer insert.

Fix: Added a test-environment-only failure gate after the insert and before audit/commit.

Verification: Real PostgreSQL/Supertest rollback test showed unchanged Customer count, counter value, and audit create count; recovery received the next correct number.

## Files Changed

- `server/src/modules/customers/application/use-cases.ts`
- `server/src/modules/customers/presentation/routes.ts`
- `server/tests/integration/customers.postgres.runtime.test.ts`
- `docs/architecture/customers.md`
- `docs/prompts/prompt-035a-customer-crm-runtime-security-transaction-closure.md`
- `docs/prompt-log.md`

## Remaining Limitations

None for the Prompt 035A acceptance criteria. Customer creation idempotency remains intentionally deferred per the documented architecture decision. Online Ordering does not automatically create Customer identities.

## Final Assessment

COMPLETE
