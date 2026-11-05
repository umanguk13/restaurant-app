# Prompt 054-R — POS → Order → KOT → Kitchen Runtime Acceptance

**Status: COMPLETE**

## Acceptance summary

The existing browser-to-PostgreSQL flow was exercised end to end without mocks:

1. Signed in as the disposable A1 acceptance user and selected Outlet A1 in the application context shell.
2. Created and placed an order in POS.
3. Created its KOT through the existing order UI and assigned the configured kitchen station.
4. Opened the API-backed KDS and advanced the KOT item from `QUEUED` to `IN_PROGRESS`.
5. Switched the A1 user to Outlet A2. The A1 KOT queue cleared and the API denied KOT access for that outlet.
6. Signed in as the A2 user, selected Outlet A2, and confirmed its authorized POS, Orders, KOT, and Kitchen navigation.
7. Signed out and confirmed the application returned to `/login`, removed the refresh token from session storage, and disconnected the realtime session.

The browser flow used the production-optimized Angular client served locally against the live API and disposable PostgreSQL database. No API mocks or injected KOT records were used.

## PostgreSQL evidence

The browser-created order and ticket were verified in PostgreSQL 18.6:

| Record | ID | Evidence |
| --- | --- | --- |
| Order `POS-09f7-2` | `1923fb6b-9899-4776-9f60-6b1aeaa94779` | `PLACED`, owned by Outlet A1 |
| KOT `POS-09f7-2` | `cb495858-c85f-4ead-84be-88b01db0f4db` | `IN_PROGRESS`, linked to the order and A1 kitchen |
| KOT item | `e74bc482-4652-4278-a798-8e895615f9f9` | `Item P053-A-AVAILABLE`, quantity 1, assigned to the A1 station, `IN_PROGRESS` |

The item history contains the actual `QUEUED → IN_PROGRESS` transition by the A1 user. PostgreSQL audit rows record successful `KOT_CREATED`, `KOT_QUEUED`, `KOT_STARTED`, and `KOT_ITEM_STATUS_CHANGED` actions, scoped to Outlet A1 and attributed to that user.

## Authorization and runtime matrix

The focused integration suite was rerun against a separately created and migrated database, `prompt054r_runtime_verify_20261006`. All five runtime tests passed. They cover:

- Outlet-specific menu availability and order creation.
- A2 authorized order creation and A1 denials for other outlet, restaurant, workspace, organization, body, and capability scopes.
- Outlet-scoped order reads and cross-outlet order denial.
- Restaurant-scoped kitchen listing and outlet-scoped station/KOT capabilities.
- KOT creation, identical idempotent replay, conflicting replay rejection (`409`), lifecycle transitions, history, and audit.
- Concurrent same-target transition attempts: exactly one succeeds (`200`) and the other is rejected (`400`); only one transition history/audit entry is persisted.
- Forged outlet query filters cannot widen queue results.
- A1 cannot read or transition A2’s KOT. The cross-outlet transition returns `403`, and the A2 KOT and item remain `QUEUED` before A2’s authorized positive-control transition succeeds and is audited.
- A restricted user cannot read the queue or transition a KOT.
- Forged organization/workspace/restaurant/outlet headers are denied for KOT list, detail, and transition requests.
- Denied cross-outlet operations produce the expected authorization-denial audit records.

No capability or authorization behavior was weakened to obtain these results.

## Realtime and logout

The backend recorded an authenticated realtime connection for the selected A1 outlet and a subscription to `operations.kitchen.outlet.<A1-outlet-id>`. On logout, the client closed that connection; the browser returned to login and the refresh token was absent from session storage.

KOT event publishing is not part of the current contract: Kitchen use cases do not publish KOT events and the integration event catalog has no KOT producer. Therefore this acceptance does **not** claim realtime KOT delivery; the KDS uses its existing manual refresh behavior.

## Regression results

| Command | Result |
| --- | --- |
| `npm run server:test` | Passed: 74 suites, 209 tests; 20 suites and 121 tests skipped by existing gates |
| Focused PostgreSQL runtime suite with `POS_ORDERS_RUNTIME=1` | Passed: 5 tests on a fresh migrated PostgreSQL database |
| `npm test -- --watch=false` | Passed: 54/54 browser tests |
| `npm run server:build` | Passed |
| `npm run build:client` | Passed |
| `npm run build:client:pwa` | Passed |

The client builds emitted the existing bundle and stylesheet budget warnings (860.62 kB initial bundle; POS stylesheet 5.54 kB; online-ordering stylesheet 5.22 kB). Budgets were not raised and tests were not disabled.

## Limitations

- No controlled transaction-failure/rollback injection was performed; this acceptance introduced no failure hook or test-only business behavior.
- KOT realtime publishing remains unsupported as described above.
- Browser evidence verifies the A1 flow and context boundary; the A2 authorized transition positive control was verified by the PostgreSQL runtime test rather than by creating another browser order.

## Final recommendation

**Prompt 054-R is complete.** The existing POS → Order → KOT → Kitchen path and its outlet authorization boundaries have browser, PostgreSQL, audit, and regression evidence. Ready for the next separately scoped prompt. No Prompt 055 implementation is included here.
