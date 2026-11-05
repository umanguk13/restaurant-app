# Prompt 038A - Notifications Final Acceptance

## Status

**COMPLETE**, based on the canonical backend regression plus independent execution of every environment-gated suite. The unconfigured `npm run server:test` command still reports eight *default skips*; they are not counted as passes in that run. All eight were subsequently enabled and passed against isolated PostgreSQL databases. No Prompt 039 work was started.

## Environment

Windows host, Docker PostgreSQL 16.15 (Debian), `127.0.0.1:55438`, container `restaurant-notifications-038-db`. The fresh `restaurant_038a_notifications` database was created for this acceptance, not reused from 038. Eight additional fresh `restaurant_038a_*` databases isolated gated domain suites. Database access was configured with `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`; tests used only local disposable credentials and their existing opt-in runtime flags. The Docker container remains running for inspection.

## PostgreSQL Version/Host/Port

16.15 (Debian 16.15-1.pgdg13+2), `127.0.0.1`, port `55438`; PostgreSQL readiness check passed.

## Scratch Database

`restaurant_038a_notifications`; eight other databases are identified in the table below. Each was absent before creation, then migrated independently. 036H intentionally ran after 036G on the latter's fixture database, as required by its `beforeAll` assertions.

## Migration Results

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Fresh Notifications up/down/up | All registered migrations reapply | 15 applied, down succeeded, 15 reapplied; final clean reset also passed | PASS |
| Eight scratch suites | 15 migrations per database | All eight confirmed 15 rows in `schema_migrations` before execution | PASS |
| Schema creation | Migration runner only | No `sequelize.sync()` needed or used | PASS |

## Previously Skipped Suites

The exact baseline command was `npm run server:test` (`jest --config server/jest.config.cjs --runInBand`): 56 passed suites, eight skipped suites, 172 passed tests and 53 skipped tests before 038A changes. Each suite below used `describe.skip` because its listed opt-in flag was absent, not because PostgreSQL was unreachable. Every run used the working `127.0.0.1:55438` server and the listed migrated database via `DB_NAME` (rather than its legacy/default database and port). The online-ordering suite additionally accepts `ONLINE_ORDERING_DATABASE_URL`, which was not set.

| Previously skipped suite under `server/tests/integration/` | Gate (set to `1`) | Database | Final actual | Result |
|---|---|---|---|---|
| `online-ordering.postgres.runtime.test.ts` | `ONLINE_ORDERING_RUNTIME` | `restaurant_038a_online` | 11/11 passed after transaction-connection fix | PASS |
| `loyalty.postgres.acceptance.036f.test.ts` | `LOYALTY_RUNTIME` | `restaurant_038a_loyalty_f` | 8/8 passed | PASS |
| `loyalty.postgres.security.036g.test.ts` | `LOYALTY_SECURITY_RUNTIME` | `restaurant_038a_loyalty_g` | 5/5 passed | PASS |
| `loyalty.postgres.final.036h.test.ts` | `LOYALTY_FINAL_RUNTIME` | `restaurant_038a_loyalty_g` (requires 036G fixtures) | 4/4 passed | PASS |
| `customers.postgres.runtime.test.ts` | `CUSTOMERS_RUNTIME` | `restaurant_038a_customers` | 7/7 passed after transaction-connection fix | PASS |
| `loyalty.postgres.runtime.test.ts` | `LOYALTY_RUNTIME` | `restaurant_038a_loyalty_base` | 5/5 passed | PASS |
| `reporting.timezone.postgres.runtime.test.ts` | `REPORTING_RUNTIME` | `restaurant_038a_reporting_tz` | 8/8 passed | PASS |
| `reporting.postgres.runtime.test.ts` | `REPORTING_RUNTIME` | `restaurant_038a_reporting` | 5/5 passed | PASS |

The separate `restaurant_038a_loyalty_h` database was prepared but 036H could not run alone on it: the suite explicitly requires 036G's seeded programs, accounts, orders, and users. Running it after 036G on the latter's isolated database passed unchanged. Both ten-request concurrency tests initially failed with HTTP 500; Customer error logging showed `SequelizeConnectionAcquireTimeoutError`. Transactional reads were acquiring second connections while all ten transactions occupied the pool. Binding Customer tenancy reads and Order settings reads to their existing transaction resolved both failures without changing assertions, pool size, timeout or business behavior.

## Outlet-Only Visibility Runtime Evidence

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Restaurant user creates A1 shared alert | 201 | 201 | PASS |
| A1-only user lists/reads/dismisses A1 alert | Allowed | 200; UNREAD to READ to DISMISSED | PASS |
| A1-only unread count after create/read | Increases then returns to prior count | `before + 1`, then `before` | PASS |
| A2-only user lists/gets/reads/dismisses A1 alert | Hidden/no mutation | List excludes ID; detail/read/dismiss 404 | PASS |
| Restaurant user after A1-only dismissal | Independent unread state | Detail remains UNREAD | PASS |
| A1-only user selects A2 via `X-Outlet-Id` or query | Denied | 403 header; 404 query | PASS |
| A1-only user submits A2 or restaurant-wide body | Denied | 403 for create and bulk A2; 403 restaurant-wide create | PASS |
| A1-only user sends foreign `X-Restaurant-Id` | Cannot widen scope | 200 with every row still in restaurant A/outlet A1 | PASS |

## Authentication Matrix

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Missing, malformed, invalid, expired token on all eight protected route shapes | Rejected | 401/403 normalized errors and request IDs | PASS |
| Inactive user on all eight route shapes | Rejected | 401/403 normalized errors and request IDs | PASS |

## Authorization Matrix

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Restaurant/outlet capability for relevant routes | Authorized within assigned scope | HTTP list/detail/create/bulk/read/dismiss/count/read-all and outlet-specific tests passed | PASS |
| No Notifications capability on every route | 403, no mutation | 403; state counts unchanged | PASS |
| Unrelated Orders read capability on every route | 403, no mutation | 403; state counts unchanged | PASS |
| Foreign outlet passed to create | No cross-scope operation | 403 at centralized authorization before use case | PASS |

## Tenant Isolation

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Tenant A gets/reads/dismisses B; Tenant B gets/reads/dismisses A | Denied | 404 for foreign notification IDs | PASS |
| A creates for B user/outlet, mixed bulk A/B users | Rejected atomically | 400 user/mixed bulk; 403 foreign outlet; counts unchanged | PASS |
| Wrong organization/workspace headers | No tenant escape | JWT-scoped restaurant A results | PASS |
| Wrong restaurant/outlet headers | No tenant escape | Foreign restaurant header on restaurant route 403; foreign outlet header 403; A1-only wrong restaurant remains A1-scoped | PASS |
| Body/query tenant overrides | Denied | 400 unexpected body/query tenant keys; foreign outlet query 404 | PASS |

## User Isolation

Direct A1 notification was absent for A2. Shared restaurant and outlet alerts remained UNREAD for A2 after A1 read them. Targeted bulk alert for A1 returned 404 for A2; outlet-only A2 could not read or dismiss A1's shared alert. **PASS**.

## Lifecycle

`UNREAD -> READ -> DISMISSED` passed; `DISMISSED -> READ` returned 409; repeated read/dismiss returned 200 without duplicate recipient state. **PASS**.

## Unread Count

Direct alert 1 to 0 on read, independent shared critical/info severity counts for A1 and A2, outlet-filtered read-all updated one then zero on repeat, and A1-only outlet count before/after read all passed. **PASS**.

## Expiration

Expired notification persisted in PostgreSQL and did not appear in the active feed. **PASS**.

## Pagination

102 system alerts returned in pages of 100 and 2; all IDs unique and repeat page stable, pageSize 101 rejected with 400. **PASS**.

## Idempotency

Same key/payload replayed the original ID; changed payload returned 409; concurrent same-key bulk returned one logical notification; reversed bulk user order replayed the same ID; persisted SHA-256 hash matched 64 lowercase hex characters. **PASS**.

## Bulk Creation

Mixed local/foreign users rejected without partial rows. Internal use case deduplicated `[A2,A1,A2]` to two state rows, and replay with `[A1,A2]` returned the original ID. **PASS**.

## Rollback

Test-only controlled failures after direct and bulk row creation returned 503; notification, recipient, successful audit, and idempotency counts/records remained unchanged. PostgreSQL orphan recipient and orphan idempotency-reference queries both returned zero. **PASS**.

## Audit

Fresh PostgreSQL persisted `NOTIFICATION` CREATE (single and bulk), UPDATE (read and read-all), DELETE (dismiss) and centralized `AUTHORIZATION_DENIED`/`AUTHORIZATION`/`DENIED` records. Successful notification audit rows all had actor, organization, workspace, restaurant, and request IDs; test assertions checked outlet/scope on relevant actions. Metadata in notification and successful audit rows matched zero password/token/JWT/credential/secret leakage; safe orderId remained. **PASS**.

## Database Integrity

PostgreSQL `information_schema` confirmed UUID primary and ownership columns in all three tables. `pg_constraint` confirmed primary keys, tenant/user FKs, unique `(notification_id,user_id)`, notification/restaurant composite FK and unique `(restaurant_id,idempotency_key)`. Direct queries returned `0` orphan recipients, `0` orphan idempotency references, `0` tenant-lineage mismatches, `0` secret notification metadata rows and `0` incomplete/sensitive successful audit rows. **PASS**.

## Index Verification

`pg_indexes` confirmed `notifications_restaurant_feed_idx`, `notifications_direct_feed_idx`, `notifications_outlet_feed_idx`, `notifications_restaurant_wide_feed_idx`, `notifications_expiration_idx`, `notification_recipients_user_state_idx`, and recipient/idempotency unique indexes. **PASS**.

## OpenAPI

Existing OpenAPI test now checks all seven paths/eight operations, bearer security, normalized 400/401/403/404/409/500 errors, `id` parameters, create and bulk JSON schemas/required idempotency headers, controlled types/severity, recipient states, list pagination and page-size maximum. Test passed. **PASS**.

## Full Regression

Final canonical `npm run server:test`: 56 suites passed, 8 opt-in suites skipped by default, 174 tests passed, 53 skipped, 0 failed. The eight skipped suites are the exact 53 tests executed **separately** with proper flags on isolated databases: 8/8 suites and 53/53 tests passed, 0 failed. Thus all 64 suites/227 tests have passing evidence across the canonical and gated runs, with zero unresolved environment-gated skips; this is not a claim that one invocation ran all 64 suites.

## Builds

`npm run server:build`: PASS. `npx tsc -p server/tsconfig.spec.json --noEmit`: PASS. `npm run build:client`: PASS, with initial-bundle and two component style-budget warnings.

## Defects Fixed

- Outlet-only notification users previously failed restaurant-scoped route authorization before visibility checks. Existing authorization now checks the selected authorized outlet, and restaurant-wide feed rows require restaurant read capability.
- Notification creation checks the validated payload outlet, preventing cross-outlet body/header mismatches from creating alerts.
- Customer and Order transactional reads now reuse the current Sequelize connection, fixing reproducible pool-acquisition timeouts in two previously gated ten-request concurrency tests.
- Runtime tests now assert outlet-only state/overrides, internal deduplication, bulk rollback, and detailed OpenAPI parity without relaxing existing expectations.

## Remaining Limitations

The repository's default canonical command still opts out of the eight PostgreSQL suites when their flags are unset. They must be run with their individual flags and isolated databases as recorded above; 036H additionally requires 036G fixtures. This is an operational test-runner convention, not an unverified gate. External notification delivery, WebSockets, RabbitMQ consumers, Redis pub/sub, email, SMS, WhatsApp, push, and frontend notification UI remain outside Prompt 038/038A.