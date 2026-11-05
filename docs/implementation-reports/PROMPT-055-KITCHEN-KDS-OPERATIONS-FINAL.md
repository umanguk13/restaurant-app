# Prompt 055 — Kitchen / KDS Operations

**Status: COMPLETE**

## Delivered

- Replaced the Kitchen demo queue with the existing outlet-scoped KOT API and lifecycle.
- Added KOT/item status display, allowed item progression, item cancellation/voiding, and whole-KOT cancellation through existing capabilities and routes.
- Applied the existing `stationId` list filter in the KOT repository through associated KOT items; the KDS requests station-filtered data and displays the matching items.
- Kept mutations server-authoritative: after a successful action the client reloads the KOT, and it reconciles stale/conflicting responses from backend state.
- Refreshes expired capabilities before treating an outlet queue as forbidden and clears outlet-scoped data when context changes.
- Documented operations and contract boundaries in [kitchen-kds-operations.md](./docs/architecture/kitchen-kds-operations.md) and [kitchen-kot.md](./docs/architecture/kitchen-kot.md).

No new business endpoints, authorization rules, KOT event producers, or state transitions were introduced. KOT push remains unsupported by the existing backend; the KDS relies on initial load, manual refresh, mutation reconciliation, and refresh after reconnect.

## Browser acceptance

The API-backed browser flow was exercised against the local API and disposable PostgreSQL fixture with mocks disabled:

1. As the A1 user, selected Outlet A1, created and placed a POS order, created its KOT, then advanced the item through `QUEUED → IN_PROGRESS → READY → COMPLETED`.
2. Switched that user to Outlet A2. The outlet queue was denied and the previous A1 KOT was no longer displayed. Switching back to A1 loaded its queue again.
3. Signed in as the authorized A2 user (`pos-a2@acceptance.example.com`), selected Outlet A2, and opened the KDS. An A2 KOT and its A2 station item were visible.
4. Advanced the A2 item from `IN_PROGRESS` to `READY`; the KDS reloaded and displayed the server-returned status.
5. Selected the A2 station filter and confirmed the station-assigned ticket remained visible in the filtered view.
6. Signed out. The browser returned to `/login`; local and session storage contained no keys after logout.

The final production/PWA build was completed and the served browser page was reloaded successfully afterward. Capability-expiration recovery is additionally covered by the focused component regression test.

## PostgreSQL/runtime acceptance

The opt-in integration suite passed **5/5 tests** against a fresh, migrated disposable PostgreSQL database. It verified:

- KOT lifecycle transitions and persisted item/KOT history and audit.
- Station filtering returns the station-associated KOT item.
- Cross-outlet transition and cancellation attempts are denied; authorized A2 positive controls succeed.
- The other outlet's KOT remains unchanged after denied cross-outlet attempts.
- Audit/history behavior for successful and denied operations.

The runtime suite is opt-in (`POS_ORDERS_RUNTIME=1`); the default backend test command skips runtime-gated database suites.

## Regression results

| Command | Result |
| --- | --- |
| Focused KDS client suite | Passed: 20/20 |
| Focused PostgreSQL POS/Orders/KOT runtime suite | Passed: 5/5 on a fresh migrated disposable database |
| `npm run server:test` | Passed: 74 suites and 209 tests; 20 suites and 121 tests skipped by existing gates |
| `npm test -- --watch=false` | Passed: 72/72 browser tests |
| `npm run server:build` | Passed |
| `npm run build:client:pwa` | Passed |

The production build reports existing configured budget warnings: the initial bundle is 873.60 kB, the POS stylesheet is 5.54 kB, and the online-ordering stylesheet is 5.22 kB. No budgets were increased and no tests were disabled.

## Contract boundaries and recommendation

- KOT event publishing is not implemented by the current backend. The existing authorized kitchen channel is not treated as a KOT event source.
- Reprint, hold, bump, recall, automatic reassignment, and offline mutation synchronization are outside this contract.
- No artificial endpoints or domain behavior were added to close these boundaries.

**Prompt 055 is complete.** The existing KOT workflow is covered by client tests, PostgreSQL runtime assertions, and A1/A2 browser acceptance. Ready for the next separately scoped prompt; no Prompt 056 work is included here.
