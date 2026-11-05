# Prompt 054 — POS, KOT, and Kitchen Integration

**Status: SUPERSEDED — Prompt 054-R completed browser and PostgreSQL acceptance. See [PROMPT-054-R-FINAL.md](./PROMPT-054-R-FINAL.md) for the final evidence and status.**

## Delivered

- Replaced the demo Kitchen Display queue with outlet-scoped KOT reads and backend-supported item status transitions.
- Added an explicit KOT creation flow to eligible order details. Users select an active kitchen, assign every order item to an active station, and submit through the existing idempotent KOT API.
- Kept the backend authoritative for outlet context, eligible order states, station ownership, lifecycle transitions, persistence, history, and audit.
- Registered the existing Kitchen schema migration as migration 028 so clean databases receive the Kitchen tables.
- Fixed PostgreSQL-discovered KOT persistence issues: Sequelize operator import in the migration, quoted timestamp columns in counter SQL, authoritative order type/source fields, and fixed-length SHA-256 idempotency request hashes.
- Serialized existing-KOT command mutations with row locks; item transitions lock the parent KOT before updating an item and deriving aggregate status.
- Kept the UI's refresh behavior compatible with the existing contract. KOT event types have no registered producer, so real-time KOT delivery is not claimed.

No new business endpoint or synthetic event producer was added.

## PostgreSQL/runtime acceptance

The focused runtime suite ran against a newly migrated disposable PostgreSQL database and passed **5 tests**. It covered:

- Outlet-specific menu availability and order creation behavior.
- Outlet authorization and cross-outlet denial for existing order/KOT resources.
- Restaurant-scoped kitchen listing and outlet-scoped station listing with separate scoped grants.
- Explicit KOT creation for an eligible order, including an idempotent replay.
- Item transition persistence, derived KOT status, history, and successful audit records.
- Forged outlet query filtering and cross-outlet KOT detail denial, with the other outlet's KOT unchanged.

The acceptance fixture grants `kitchen.read.restaurant` through a dedicated restaurant-scoped read role. It does not assign the outlet user's broader order/KOT role at restaurant scope.

## Regression results

| Command | Result |
| --- | --- |
| `npm run server:test` | **74 suites passed; 20 skipped. 209 tests passed; 121 skipped.** |
| Focused Kitchen use-case tests | **3 passed** |
| Focused PostgreSQL POS/Orders/KOT runtime acceptance | **5 passed** |
| `npm run server:build` | **Passed** |
| `npm test -- --watch=false` | **53 passed** |
| `npm run build:client` | **Passed** |

The frontend build reports the existing configured bundle and style budget warnings. No budgets were increased and no tests were disabled. The default backend suite skips its explicitly gated database runtime suites; the focused PostgreSQL suite was run separately with its runtime flag enabled.

## Browser acceptance and limitations

The browser acceptance was subsequently completed for a real POS order, KOT creation, and KDS item transition against PostgreSQL. A1-to-A2 context switching, outlet denial, the A2 positive control, realtime context, logout cleanup, and updated regression results are documented in [PROMPT-054-R-FINAL.md](./PROMPT-054-R-FINAL.md).

KOT event publishing remains unsupported: the existing event types are not registered in the integration event catalog and Kitchen use cases do not publish them. The KDS uses the existing manual refresh behavior. The expanded PostgreSQL runtime suite exercised concurrent transition attempts; controlled rollback injection was not performed.

## Recommendation

Prompt 054-R closes the remaining browser/runtime acceptance gap without adding a new business endpoint or KOT event producer. The final status and next-step recommendation are recorded in [PROMPT-054-R-FINAL.md](./PROMPT-054-R-FINAL.md). Prompt 052 or other domain behavior has not been implemented as part of this work.
