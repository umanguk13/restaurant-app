# Prompt 035 — Customer & CRM Backend Foundation

## Status

PARTIAL

## Scope Implemented

- Added `server/src/modules/customers/` with domain, application, infrastructure, and presentation layers.
- Added tenant-owned Customer and CustomerAddress entities.
- Added restaurant-scoped server-generated customer numbers using a PostgreSQL counter.
- Added Customer CRUD, search/filtering, deactivation, nested address CRUD, default-address handling, and read-only customer order history.
- Added scoped Customer, CustomerAddress, and CustomerOrder capabilities.
- Added centralized audit records for customer/address mutations.
- Added OpenAPI paths and schemas.
- Added unit tests and a real PostgreSQL/Supertest runtime suite.
- No Loyalty, marketing, scoring, integrations, frontend, or customer authentication was implemented.

## Data Model

Customer ownership is Organization -> Workspace -> Restaurant. Customers are not outlet-owned, allowing one restaurant customer identity to span outlets. CustomerAddress belongs to one Customer. Customer deactivation is soft; address deletion is physical. Existing Orders already have nullable `customerId`; no new order model or required customer relationship was introduced.

## API Endpoints

- `POST /api/v1/customers`
- `GET /api/v1/customers`
- `GET /api/v1/customers/:customerId`
- `PATCH /api/v1/customers/:customerId`
- `DELETE /api/v1/customers/:customerId` (deactivate)
- `POST /api/v1/customers/:customerId/addresses`
- `GET /api/v1/customers/:customerId/addresses`
- `GET /api/v1/customers/:customerId/addresses/:addressId`
- `PATCH /api/v1/customers/:customerId/addresses/:addressId`
- `DELETE /api/v1/customers/:customerId/addresses/:addressId`
- `GET /api/v1/customers/:customerId/orders`

## Authorization

Added restaurant-scoped capabilities:

- `customers` READ/CREATE/UPDATE/DELETE
- `customer-addresses` READ/CREATE/UPDATE/DELETE
- `customer-orders` READ

Authenticated context and authorization scope determine tenant ownership. Client organization/workspace/restaurant/customer-number fields are rejected by validation or ignored by server-side construction.

## Audit

Audited mutations:

- Customer create/update/deactivate
- CustomerAddress create/update/delete

Read operations are not audited. No secrets or authentication credentials are stored.

## Idempotency

Customer creation does not expose Idempotency-Key because existing CRUD conventions in this repository do not require idempotency for standard master-data creation. Customer numbering is transaction-safe and concurrency-safe.

## Transactions

- Customer number allocation and Customer creation share one transaction.
- Default-address changes clear the old default and create/update the new default in one transaction.
- PostgreSQL partial unique index enforces one default address per customer.

## Migration

- `npm run server:migrate`: passed
- `npm run server:migrate:down`: passed
- `npm run server:migrate` re-up: passed
- `npm run server:migrate:status`: migration `012-create-customers` applied

## PostgreSQL Runtime

Scratch database: `restaurant_customers_035` on PostgreSQL 18.6, localhost:55432.

Verified:

- `customers`, `customer_addresses`, and `customer_number_counters` persistence
- Organization/workspace/restaurant foreign keys
- Customer number unique constraint per restaurant
- Partial unique default-address index
- Customer/address/search indexes
- 12 customers persisted: 11 in Restaurant A and 1 in Restaurant B
- 11 distinct numbers in Restaurant A and 1 distinct number in Restaurant B
- 2 addresses with 1 default
- 15 Customer audit records

A duplicate customer number across different restaurants is expected because uniqueness is restaurant-scoped.

## Security Matrix

| Scenario | Expected | Actual | Status |
|---|---:|---:|---|
| Missing token | 401 | 401 | PASS |
| Authenticated Restaurant A create | 201 | 201 | PASS |
| Client tenant/number override | 400 | 400 | PASS |
| Restaurant A reads Restaurant B customer | reject | 403/404 | PASS |
| Restaurant B creates/updates own customer | success | 201/200 | PASS |
| Restaurant A search excludes Restaurant B | no leak | no results | PASS |
| Address customer ownership | same-restaurant only | enforced | PASS |
| Invalid token | 401 | covered by existing auth tests | PASS |
| Inactive user | reject | existing auth behavior | PARTIAL |
| Wrong workspace/organization HTTP matrix | 403 | not independently exercised in this slice | PARTIAL |

## Concurrency

- Concurrent requests: 10
- Successful requests: 10
- Duplicate customer numbers within Restaurant A: 0
- Duplicate IDs: 0
- Counter allocation: PostgreSQL upsert counter advanced safely

## Tests

- Focused Customer runtime: 1 suite, 5 tests passed
- Focused Customer unit: 1 suite, 3 tests passed
- Focused Customer OpenAPI: 1 suite, 1 test passed
- Full backend: 47 suites passed, 4 skipped
- Full tests: 143 passed, 21 skipped
- Skipped tests: existing runtime-gated PostgreSQL suites when the final non-runtime regression command ran without database variables

## Builds

- Backend typecheck: passed
- Backend build: passed
- Client build: passed with existing bundle-budget warnings

## Defects Found

### DEFECT 1

Symptom: Customer authentication runtime login returned 401 before Customer routes could be tested.

Root Cause: Customer router used broad root-mounted authentication middleware and intercepted `/auth/login`.

Fix: Scoped Customer authentication middleware to `/customers`, matching the established Online Ordering route composition fix.

Verification: Real Customer login and all Customer HTTP runtime tests passed.

## Files Changed

- `server/src/modules/customers/domain/entities.ts`
- `server/src/modules/customers/domain/repositories.ts`
- `server/src/modules/customers/application/use-cases.ts`
- `server/src/modules/customers/infrastructure/models.ts`
- `server/src/modules/customers/infrastructure/mappers.ts`
- `server/src/modules/customers/infrastructure/repositories.ts`
- `server/src/modules/customers/infrastructure/migrations/012-create-customers.ts`
- `server/src/modules/customers/presentation/validators.ts`
- `server/src/modules/customers/presentation/controllers.ts`
- `server/src/modules/customers/presentation/routes.ts`
- `server/src/modules/customers/index.ts`
- `server/src/modules/access/domain/entities.ts`
- `server/src/modules/access/domain/capabilities.ts`
- `server/src/infrastructure/database/model-bootstrap.ts`
- `server/src/infrastructure/database/migration-runner.ts`
- `server/src/routes/index.ts`
- `server/src/infrastructure/openapi/openapi.ts`
- `server/src/infrastructure/openapi/customers.openapi.ts`
- `server/tests/unit/customers.use-cases.test.ts`
- `server/tests/unit/openapi.customers.test.ts`
- `server/tests/integration/customers.postgres.runtime.test.ts`
- `docs/architecture/customers.md`
- `docs/prompts/prompt-035-customer-crm-backend-foundation.md`
- `docs/prompt-log.md`

## Remaining Limitations

- Customer creation rollback after a deliberately forced downstream failure was not independently tested.
- The complete live invalid-JWT, inactive-user, wrong-workspace, and wrong-organization Customer matrix was not all exercised in the Customer-specific runtime fixture, although existing authentication/authorization suites cover the shared middleware.
- Customer creation does not implement idempotency; this follows existing CRUD conventions and is documented above.
- Online Ordering does not automatically create or attach Customer identities; guest ordering remains supported and identity integration is deferred.
- Existing Orders customerId behavior was reused; no new Customer foreign key was added to the historical Orders migration.

## Final Assessment

PARTIAL
