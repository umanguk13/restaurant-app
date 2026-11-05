# Prompt 034C — Online Ordering PostgreSQL + HTTP Runtime Verification

## Status

PARTIAL

Real PostgreSQL and HTTP verification is now available and passing for the implemented Online Ordering flow. The prompt remains PARTIAL because the complete multi-tenant admin authorization matrix, separate cross-outlet/cross-restaurant fixture, and all requested live downstream-domain checks were not completed.

## Environment

- PostgreSQL: 18.6
- Host: localhost
- Port: 55432
- Scratch database: `restaurant_ordering_034c`
- Node: v24.19.0
- npm: 11.5.2
- Authentication: isolated scratch cluster with local trust authentication; no credentials committed

## Migration Verification

Commands used:

- `npm run server:migrate` for migration up
- `npm run server:migrate:status`
- `npm run server:migrate:down`
- `npm run server:migrate` for re-up

Results:

- Initial up: passed
- Down: passed
- Re-up: passed
- Final status: all 11 migrations applied, including `008-create-online-ordering`
- Direct schema query: `online_ordering_channels`, `ordering_tables`, and `ordering_sessions` exist
- Direct index query: 20 expected primary, unique, scope, status, channel/table, and expiry indexes exist
- Direct constraint query: primary keys, unique token/slug/code constraints, foreign keys, and non-null constraints exist
- `sequelize.sync()`: not used

## HTTP Runtime Verification

| Scenario | Expected | Actual | Status |
|---|---|---|---|
| Valid admin login | Authenticated token | HTTP 200 | PASS |
| Missing admin token | Reject | HTTP 401 | PASS |
| Admin channel creation | Persist active channel | HTTP 201 | PASS |
| Admin QR table creation | Persist active table/token | HTTP 201 | PASS |
| Public QR session creation | Persist session with derived scope | HTTP 201 | PASS |
| Public menu with manipulated scope query | Ignore client scope | HTTP 200, session menu returned | PASS |
| Client financial fields | Reject untrusted totals | HTTP 400 | PASS |
| Public QR order | Persist existing Orders record | HTTP 201 | PASS |
| QR order mapping | `QR` / `QR_ORDER` / session table | Verified in PostgreSQL | PASS |
| Server-side modifier total | `100.00 + 10.00 = 110.00` | Persisted grand total `110.00` | PASS |
| Same-key/same-payload replay | One logical order | Same order ID returned | PASS |
| Same-key/different-payload | Conflict | HTTP 409 | PASS |
| Same external key across sessions | No cross-session replay | Separate order created | PASS |
| Inactive channel | Reject session creation | HTTP 400 | PASS |
| Inactive QR table | Reject session creation | HTTP 404 | PASS |
| Invalid session token | Reject | HTTP 400 | PASS |
| Client restaurant/outlet fields | Reject scope override | HTTP 400 | PASS |
| Expired session menu/order | Reject both | HTTP 400 | PASS |
| Controlled database failure | Roll back all order writes | HTTP 503 and no new rows | PASS |
| Ten concurrent public orders | No duplicate IDs/numbers | 10 successful, 10 unique IDs/numbers | PASS |
| Audit persistence/token sanitization | Persist audit without raw token | Verified by database-backed test | PASS |

## Security Verification

- Authentication: valid login and missing-token admin rejection verified over HTTP.
- Authorization: valid restaurant-scoped admin capability verified for channel/table operations.
- Tenant isolation: public scope is session-derived; client scope fields are rejected.
- Restaurant isolation: direct public menu scope manipulation cannot override the session.
- Outlet isolation: session outlet remains authoritative; a full second-outlet database fixture was not completed.
- Session isolation: same external idempotency key is namespaced by session and creates separate orders.
- Expired session: menu and order requests rejected.
- Inactive channel: session creation rejected.
- Inactive QR table: session creation rejected without silently creating an unlinked session.
- Invalid authentication, inactive-user, wrong-workspace, and wrong-restaurant admin cases were not all exercised in this runtime harness.

## Idempotency Verification

- Same key/same payload: replayed the same order ID.
- Same key/different payload: returned HTTP 409; no second order was created.
- Unauthorized idempotency: public routes are unauthenticated by design; admin auth is evaluated before admin handlers. A dedicated invalid-token replay case was not added.
- Cross-session idempotency: same external key produced separate orders after session namespacing.

## Transaction Verification

- Successful transaction: order, item, modifier, history, audit, and idempotency data persisted.
- Forced failure: temporary PostgreSQL trigger raised after transaction work began.
- Rollback evidence: order count, order-item count, and idempotency count were unchanged; trigger and function were removed in `finally`.

## Audit Verification

Real database-backed runtime coverage verified audit persistence and that the session token was not present in matching audit metadata. Generic and explicit `sessionToken`/`qrToken` sanitization remains covered by the audit unit tests.

## Concurrency Verification

- Concurrent requests: 10
- Successful requests: 10
- Duplicate order IDs: 0
- Duplicate order numbers: 0
- Counter state: advanced through the existing Orders counter without collisions

## Tests

- Focused runtime suite: 1 suite, 9 tests passed
- Focused Prompt 034B/unit suites: 3 suites, 4 tests passed
- Full suites: 45 passed, 3 skipped
- Full tests: 139 passed, 14 skipped
- Skipped suites: runtime-only PostgreSQL suites when `ONLINE_ORDERING_RUNTIME` is not enabled, including the gated Online Ordering runtime suite and existing payment PostgreSQL suites

## Build Verification

- Backend build: passed, `npm run server:build`
- Backend typecheck: passed, `npx tsc -p server/tsconfig.json --noEmit`
- Client build: passed, `npm run build:client`
- Client build warnings: existing bundle-budget warnings for the initial bundle and POS/Online Ordering styles

## PostgreSQL Evidence

The isolated scratch cluster was initialized with PostgreSQL 18 utilities, started on port 55432, migrated up/down/up, and queried directly. Final migration tracking contained:

`001-create-tenancy` through `011-create-payments`, including `008-create-online-ordering`.

The final schema query returned:

- `online_ordering_channels`
- `ordering_sessions`
- `ordering_tables`

The temporary scratch cluster was stopped and removed after verification.

## Files Changed

- `server/src/infrastructure/database/migration-runner.ts`
- `server/src/routes/index.ts`
- `server/src/modules/online-ordering/presentation/routes.ts`
- `server/src/modules/online-ordering/presentation/controllers.ts`
- `server/src/modules/online-ordering/infrastructure/migrations/008-create-online-ordering.ts`
- `server/src/modules/orders/infrastructure/repositories.ts`
- `server/src/modules/orders/application/services.ts`
- `server/src/modules/orders/application/use-cases.ts`
- `server/tests/integration/online-ordering.postgres.runtime.test.ts`
- `docs/prompts/prompt-034c-online-ordering-postgresql-http-runtime-verification.md`
- `docs/prompt-log.md`

## Defects Found

### Online Ordering migration was not registered

- Symptom: clean migration status omitted `008-create-online-ordering`; Online Ordering tables were absent.
- Root cause: the central migration runner skipped the existing migration file.
- Fix: registered migration 008 between Orders and Inventory.
- Verification: clean up/re-up status and direct PostgreSQL table query passed.

### Online Ordering migration lacked runtime indexes

- Symptom: model-declared status indexes and useful session expiry index were absent from the database migration.
- Root cause: migration created scope/relationship indexes but not status/expiry indexes.
- Fix: added channel/table/session status indexes and session expiry index.
- Verification: direct PostgreSQL index query passed.

### Public routes were intercepted by authentication middleware

- Symptom: public session creation returned HTTP 401.
- Root cause: root-mounted authenticated routers ran before Online Ordering, and Online Ordering itself used a broad auth middleware.
- Fix: mounted Online Ordering before authenticated root routers and scoped its auth middleware to `/online-ordering` admin paths.
- Verification: public session/menu/order HTTP tests passed while missing-token admin requests remained HTTP 401.

### Orders counter SQL mismatched the migrated schema

- Symptom: public order creation failed because `order_number_counters.created_at` did not exist.
- Root cause: repository SQL used snake_case while the existing migration/model used quoted `createdAt`/`updatedAt`.
- Fix: aligned the counter SQL with the existing schema.
- Verification: real public orders and ten concurrent orders passed.

### Orders idempotency hash exceeded the database column

- Symptom: public order creation failed with `varchar(200)` overflow.
- Root cause: base64 request JSON was stored directly as the request hash.
- Fix: changed Orders request hashing to fixed-length SHA-256 hex, matching the existing column contract.
- Verification: real same-key replay/conflict and public order persistence passed.

### Modifier adjustments were omitted from totals

- Symptom: an item priced at `100.00` with a `10.00` modifier persisted a `100.00` grand total.
- Root cause: modifier values were initially resolved but later allocation and snapshot calculations used only `lineSubtotal`.
- Fix: included modifier adjustments in gross subtotal, discount base, tax base, line total, and grand total.
- Verification: real HTTP/PostgreSQL order persisted `110.00`.

## Remaining Limitations

- Full admin authentication/authorization matrix for invalid JWT, inactive user, wrong outlet, wrong restaurant, and wrong workspace was not completed.
- A second restaurant and second outlet fixture was not completed for live cross-restaurant/outlet isolation.
- Public HTTP rollback was verified; broad downstream Kitchen/Payments integration was outside this prompt's implemented order path.
- The runtime test is explicitly gated by `ONLINE_ORDERING_RUNTIME=1` and requires a configured scratch PostgreSQL environment.

## Final Assessment

PARTIAL
