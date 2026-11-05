# Prompt 038 - Notifications Final Acceptance

## Status

PARTIAL. The notifications PostgreSQL HTTP acceptance suite passes, but the complete backend command skipped eight environment-gated suites. The strict full-regression gate is therefore not claimed. No Prompt 039 work was started.

## PostgreSQL

Fresh, isolated Docker PostgreSQL 16.15 (Debian) database `restaurant_notifications_038`, host `127.0.0.1`, port `55438`. This was created for this run; no historical notification database results are reused. The container is `restaurant-notifications-038-db`. Do not use these local-only test credentials in production.

## Migration

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Fresh migration up | All 15 registered migrations applied | `server:migrate` passed | PASS |
| Down then up | Drop and recreate registered schema | `server:migrate:down` and `server:migrate` passed; status reports 15 applied | PASS |
| Notification indexes | Feed, outlet, direct-recipient, expiry and user-state indexes | PostgreSQL `pg_indexes` assertions passed in runtime suite | PASS |

## Domain Model

Tenant-scoped `notifications`, per-user `notification_recipients`, and transaction-scoped `notification_idempotency_keys` use UUIDs, foreign keys, unique recipient pairs and the existing migration runner. No `sequelize.sync()` or external delivery infrastructure is used.

## Notification Types

The controlled 15-type catalog and type/category mapping were exercised in domain tests; unknown type and mismatched category returned 400 over HTTP. Supported severity is INFO, WARNING, CRITICAL.

## Recipient Model

Direct user notifications have a single recipient state. Shared restaurant/outlet notifications create user state on demand; targeted bulk creation writes one base notification and one state row for each unique recipient. Recipient IDs are sorted and deduplicated at the application boundary.

## Visibility

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Direct A1 versus A2 | A1 sees notification; A2 does not | A1 list contains ID; A2 list excludes it | PASS |
| Restaurant and outlet shared alerts | Two authorized restaurant users see alerts | Both users saw alerts; one user's read did not affect the other | PASS |
| Outlet-only membership | Only users authorized for the particular outlet see its alert | No outlet-only user fixture in HTTP suite | NOT VERIFIED |

## Authentication Matrix

All eight route shapes (list, count, detail, create, bulk, read, dismiss, read-all) were exercised over HTTP with the following cases.

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Missing token | Denied | 401/403 normalized error and request ID | PASS |
| Malformed token | Denied | 401/403 normalized error and request ID | PASS |
| Invalid token | Denied | 401/403 normalized error and request ID | PASS |
| Expired token | Denied | 401/403 normalized error and request ID | PASS |
| Inactive user | Denied | 401/403 normalized error and request ID | PASS |

The test asserts denial status, not exact error code for each authentication case.

## Authorization Matrix

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Authorized list/count/detail/create/bulk/read/dismiss/read-all | Allowed | Successful HTTP operations in runtime suite | PASS |
| Missing notification capability for each route | 403 and no mutation | 403 `FORBIDDEN`; database counts unchanged | PASS |
| Unrelated Orders capability for each route | 403 and no mutation | 403 `FORBIDDEN`; database counts unchanged | PASS |
| Inactive user for each route | Denied | Authentication matrix denied every route | PASS |

## Tenant Isolation

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Tenant A accesses B notification, reads or dismisses | Denied | 404 for detail/read/dismiss | PASS |
| Tenant B accesses A notification, reads or dismisses | Denied | 404 for detail/read/dismiss | PASS |
| A creates for B user or outlet | Denied | User 400; outlet 404 | PASS |
| Wrong organization/workspace header | Cannot override JWT tenant | A list remained A-scoped | PASS |
| Wrong restaurant header | Denied | 403 | PASS |
| Foreign outlet header/filter | Cannot widen feed | A-scoped feed; foreign outlet filter 404 | PASS |
| Body/query tenant override | Denied | 400 | PASS |

## User Isolation

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Direct A1 notification | A2 cannot see | A2 list excluded ID | PASS |
| A1 reads shared outlet/restaurant alert | A2 remains unread | A2 detail remained UNREAD and count unchanged | PASS |
| Targeted bulk for A1 | A2 cannot see | A2 detail returned 404 | PASS |

## Lifecycle

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| UNREAD to READ to DISMISSED | Valid, hidden from default feed | HTTP state changes and dismissed-status query passed | PASS |
| DISMISSED to READ | Rejected | HTTP 409 | PASS |
| Repeated read and dismiss | Idempotent; no duplicate state | 200; recipient count remained one | PASS |

## Read State

Per-user recipient state was asserted via HTTP and PostgreSQL recipient row counts. Read/dismiss audit rows were persisted once each for the direct alert.

## Unread Count

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| New direct alert, then read | 1 then 0 | 1 then 0 | PASS |
| Shared critical/info alert, one user reads | A1 decreases; A2 unchanged | A1 2 to 1 to 0; A2 stayed 2 | PASS |
| Outlet-filtered read-all, repeated | One update then zero | `updatedCount` 1 then 0; A2 unchanged | PASS |

## Expiration

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Expired notification | Persisted but excluded from feed | Row exists; active list excludes ID | PASS |

## Pagination

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| 102 active system alerts with page size 100 | 100 + 2, stable and unique | Two pages; 102 unique IDs; repeat page stable | PASS |
| Requested page size 101 | Rejected | 400 | PASS |

## Idempotency

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Same key/payload | Original notification ID | Replay returned same ID | PASS |
| Same key/different payload | Conflict | 409 for single and bulk | PASS |
| Concurrent same-key bulk | One logical creation | Two 201 responses with same ID, one base row and one recipient row | PASS |
| Same bulk recipients reversed | Same creation | 201 replayed original ID; two recipient rows total | PASS |
| Hash format | Fixed SHA-256 | Persisted hash matched 64 hex characters | PASS |

## Bulk Creation

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Mixed local and foreign users | All-or-nothing rejection | 400; notification/recipient counts unchanged | PASS |
| Two local recipients, replay reversed | One state row per user | 201; two recipient rows, same notification ID on replay | PASS |

## Rollback

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Test-only failure after notification creation | No partial notification, recipients, audit or idempotency key | 503; all four database checks unchanged/absent | PASS |

## Audit

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Create, bulk, read, dismiss, read-all | Persisted actor/tenant and safe metadata | Audit records asserted in PostgreSQL for each operation | PASS |
| Missing/unrelated capability | Centralized denial record | `AUTHORIZATION_DENIED`/`AUTHORIZATION`/`DENIED` records increased | PASS |
| Sensitive notification metadata | No credential/token fields in persisted JSON | password, accessToken, refresh_token and database_credentials removed; safe orderId retained | PASS |

## OpenAPI

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Notification path/schema parity | All eight route shapes documented | Focused OpenAPI Jest suite passed | PASS |

## Index Verification

PostgreSQL `pg_indexes` runtime check passed for `notifications_restaurant_feed_idx`, `notifications_direct_feed_idx`, `notifications_outlet_feed_idx`, `notifications_restaurant_wide_feed_idx`, `notifications_expiration_idx`, `notification_recipients_notification_user_unique`, and `notification_recipients_user_state_idx`.

## Regression

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Notifications HTTP acceptance | All cases on PostgreSQL | 8 passed | PASS |
| Full backend command | No failures or unverified suites | 56 suites/172 tests passed; 8 suites/53 tests skipped by existing gates | PARTIAL |
| Notification lifecycle/OpenAPI unit tests | Pass | Passed | PASS |

## Builds

`npm run server:build` and `npx tsc -p server/tsconfig.spec.json --noEmit` passed on final code. `npm run build:client` passed with initial-bundle and two component style-budget warnings.

## Defects Fixed

Bulk application use cases now normalize recipient sets and exclude transport-only fields from idempotency hashing. Secret metadata filtering now catches separator/case variants and nested keys. PostgreSQL and focused unit regressions cover both fixes.

## Remaining Limitations

Eight existing environment-gated backend suites were skipped by the full regression command; their database-specific assertions are not attributed to this acceptance. Outlet-only authorization visibility lacks a dedicated runtime fixture. These gaps prevent a COMPLETE status. External delivery providers, WebSockets, RabbitMQ consumers, Redis pub/sub, email, SMS, WhatsApp, push, and frontend notification UI remain intentionally out of scope.

## Final Assessment

PARTIAL. The notification foundation is implemented and the fresh PostgreSQL notifications suite passes, but the strict completion gate is not satisfied until the skipped backend suites and outlet-only visibility are verified. Do not proceed to Prompt 039 on this evidence alone.