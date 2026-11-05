# Prompt 063 — Completed Order Void and Inventory Reversal

## 1. Status

**COMPLETE**

The completed-order void lifecycle, existing inventory-consumption reversal, browser flow, fresh PostgreSQL acceptance, regression suites, and required builds passed. Prompt 064 is **READY**.

## 2. Objective

Allow an authorized operator to administratively invalidate a completed order as `VOIDED`, using the persisted inventory-consumption reversal from Prompt 062 in the same transaction.

## 3. Scope and Non-goals

Implemented only the completed-order void lifecycle, its confirmation/display flow, and its inventory reversal integration. No refund/payment behavior, Kitchen/KOT mutation, Procurement behavior, void-specific reporting semantics, new real-time behavior, new endpoint, or new authorization policy was introduced.

## 4. Existing Cancellation Contract

The existing `POST /orders/:id/cancel` endpoint and `orders.CANCEL` capability remain the entry point. Existing pre-completion cancellation behavior is unchanged. A request against a locked `COMPLETED` order is mapped to `VOIDED`; ordinary callers cannot set `VOIDED` through the generic status operation.

## 5. Lifecycle Transition

The only new lifecycle transition is `COMPLETED → VOIDED`. `CANCELLED` remains the state for cancellations before completion. The terminal void state cannot be re-entered to apply a second reversal.

## 6. API and Data Contract

No new route or request shape was added. `VOIDED`, `voided_at`, and `void_reason` are additive order state/metadata. The existing cancellation response distinguishes a void from a pre-completion cancellation.

## 7. Authorization

The existing `orders.CANCEL` permission is checked at the resolved order scope. The runtime operator had that permission at Outlet A1. Runtime integration coverage also exercised unauthorized and out-of-scope requests; no authorization checks were weakened.

## 8. Tenant and Outlet Isolation

The reversal validates organization, workspace, restaurant, outlet, and actor scope against the locked order and its consumption. PostgreSQL integration coverage passed for authorized scope and foreign/restricted scope cases. The UI did not receive a broader context or permission.

## 9. Transaction Boundary

The order is locked and the existing reversal service runs before the order update inside the same database transaction. Order status, void metadata, status history, reversal ledger/lines, stock balance and movement writes, and audit evidence therefore commit or roll back together.

## 10. Reversal Source of Truth

Reversal quantities, units, and source-line relationships come from the persisted consumption snapshot and original sale movements. The current recipe is not re-resolved, so later recipe edits do not change the reversal.

## 11. Inventory Ledger Effects

For the browser-accepted order, PostgreSQL recorded one original consumption, one reversal header, and three reversal lines. The existing `SALE_CONSUMPTION` rows remain the original sale evidence; reversal is recorded separately through the established reversal ledger and movement flow.

## 12. Missing Consumption

A legacy completed order without a consumption record can be voided without creating a zero-quantity reversal. Its order history identifies the reversal state as `NOT_APPLICABLE`. This path passed the PostgreSQL runtime suite.

## 13. Duplicate and Concurrent Requests

The order lock serializes competing void attempts. The PostgreSQL runtime suite verified that one concurrent request succeeds, a repeated void is rejected, and only one reversal is applied.

## 14. Failure and Retry

Injected reversal failure rolled back the void and its related writes. A retry after rollback succeeded. This was verified against PostgreSQL; no partial success fallback was introduced.

## 15. Audit and Status History

The void is recorded in order status history and audit evidence using the existing infrastructure. The browser order detail showed `COMPLETED → VOIDED` and “Inventory consumption reversal recorded.”

## 16. Payment, Kitchen, and Reporting Boundaries

The confirmation explicitly states that payments and kitchen records are not changed. The void path does not call payment/refund operations or mutate KOT/Kitchen records. Existing report status filters were left unchanged; no new void reporting semantics were added.

## 17. Client Flow

The Orders page exposes the completed-order void action only when the existing cancellation capability is available. The operator must confirm the explicit `COMPLETED → VOIDED` action. The detail view then renders canonical backend status, void metadata, status history, and reversal outcome.

## 18. Fresh PostgreSQL Runtime

| Component | Runtime |
|---|---|
| Database | `restaurant_063_prompt_runtime_20261008` (fresh PostgreSQL 18.6 runtime) |
| Migrations | 33 applied; 0 pending |
| Backend | Compiled `dist/server/server.js`, local test runtime on port 3000 |
| Frontend | Production-optimized PWA artifact served at `http://localhost:4200` |
| API readiness | `/api/v1/health/readiness` returned HTTP 200, `ready` |
| Mocks | Disabled (`enableApiMocks: false`) |

The compiled server used `NODE_ENV=test` for the local loopback PostgreSQL acceptance runtime; production-mode environment validation correctly rejects a loopback database host. The frontend used the built PWA artifact and its local API configuration.

## 19. Migration Acceptance

Migration 033 added the void state and metadata. All 33 current migrations applied with zero pending migrations. Migration 033 passed an empty-schema down/up round-trip; its rollback guard protects databases containing void records.

## 20. Focused PostgreSQL Runtime Suite

The Prompt 062 PostgreSQL runtime suite was extended for the Prompt 063 HTTP flow and passed **14/14 tests**. Coverage included v1/v2 recipe snapshots, multi-item reversal, missing consumption, authorization/scope, concurrency, duplicate void, and injected-failure rollback/retry.

## 21. Browser Acceptance

Using the production-built PWA with mocks disabled, the Outlet A1 operator opened completed order `R061-14`, reviewed the explicit confirmation, and confirmed the void. The detail view updated to `VOIDED`, displayed the void timestamp and `COMPLETED → VOIDED` history entry, and reported that inventory reversal was recorded.

The browser runtime had realtime WebSockets disabled, so attempted WebSocket handshakes returned 503. The acceptance used the synchronous HTTP result and persisted PostgreSQL state; no real-time transport behavior is claimed or changed.

## 22. Direct PostgreSQL Evidence

For order `R061-14` (`41eaada1-b9de-48e2-a1b2-85244a8733a9`), the database showed:

| Check | Before browser confirmation | After browser confirmation |
|---|---:|---:|
| Order status | `COMPLETED` | `VOIDED` |
| Consumption records | 1 | 1 |
| Reversal headers | 0 | 1 |
| Reversal lines | 0 | 3 |
| Status history | Through `READY → COMPLETED` | Includes `COMPLETED → VOIDED` |

## 23. Focused Unit and UI Tests

- Order lifecycle unit tests: **13/13 passed**.
- Focused Angular Order/Inventory tests: **13/13 passed**.
- No focused test failures or skips were reported.

## 24. Full Regression and Builds

Full regression:

- `npm run server:test`: **77 suites passed, 23 skipped**; **241 tests passed, 163 skipped, 0 failed** (100 suites, 404 tests total). Runtime-only suites remain opt-in and were separately exercised above.
- `npm test -- --watch=false`: **114/114 Angular tests passed**, 0 failures.

Builds:

| Command | Result |
|---|---|
| `npm run server:build` | PASS |
| `npm run build:client` | PASS |
| `npm run build:client:pwa` | PASS |

The Angular builds emitted existing bundle/style budget warnings; all builds completed successfully.

## 25. Acceptance Matrix and Remaining Blockers

| Acceptance | Result | Evidence |
|---|---|---|
| Completed order can be voided through the existing authorized operation | PASS | Browser flow and PostgreSQL runtime |
| Confirmation is explicit | PASS | Browser confirmation dialog |
| Existing inventory reversal is reused transactionally | PASS | 14/14 PostgreSQL runtime tests |
| Persisted consumption snapshot is reversed | PASS | Recipe-version and multi-item runtime coverage |
| Missing consumption is handled as not applicable | PASS | PostgreSQL runtime case |
| Duplicate/concurrent requests do not double-reverse | PASS | PostgreSQL runtime cases |
| Failure rolls back and can be retried | PASS | Injected-failure PostgreSQL case |
| Scope and authorization remain enforced | PASS | Restricted/foreign-scope runtime cases |
| Payments and Kitchen/KOT remain unchanged by the void path | PASS | Confirmation and implementation boundaries |
| Focused tests, full regressions, and builds pass | PASS | Results in Sections 20, 23, and 24 |

**Remaining blockers: NONE.**

## 26. Prompt 064 Readiness

**Prompt 064: READY.**

Prompt 063 is **COMPLETE**. The completed-order void flow reuses the existing inventory-consumption reversal without adding refunds, Kitchen/KOT behavior, reporting semantics, new endpoints, or new authorization behavior.
