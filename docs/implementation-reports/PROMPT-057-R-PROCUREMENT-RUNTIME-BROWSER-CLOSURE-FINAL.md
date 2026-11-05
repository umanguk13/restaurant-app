# Prompt 057-R — Procurement Runtime and Browser Closure

**Status: COMPLETE**

## Outcome

Closed the remaining Inventory–Procurement integration gaps by wiring the active Procurement workspace to the existing APIs and completing PostgreSQL and live-browser acceptance. Receipt posting and cancellation continue to update Procurement and Inventory atomically through the existing transaction boundary.

## Implementation

- Replaced the active Procurement workspace's in-memory runtime data with API-backed Suppliers, Purchase Orders, Goods Receipts, and Inventory item/unit choices.
- Added context-aware loading and clearing, explicit empty/loading/error/unauthorized states, capability-gated actions, backend-generated idempotency keys, and authoritative detail reloads after lifecycle mutations.
- Normalized numeric form input values to the string decimals required by the backend contract.
- Redirected legacy `/suppliers` routes to the supplier section of the Procurement workspace.
- Scoped Procurement collection queries to authenticated restaurant/outlet context rather than client-supplied tenant query parameters.
- Added transaction-scoped row locks for receipt and purchase-order-item reads during posting.
- Added focused component coverage for API loading, purchase-order and receipt creation, receipt posting and authoritative refresh, conflict messaging, outlet changes, and forbidden responses.

## PostgreSQL acceptance

Applied the complete migration set to a fresh disposable PostgreSQL database and ran the opt-in HTTP runtime suite: **8/8 tests passed**.

The Procurement acceptance case verified:

- Starting stock of 5 units at cost 2 and 30 units at cost 3.
- A posted receipt adding 6 units at cost 10 and 20 units at cost 5, resulting in persisted balances of 11 at weighted average cost 6.363636 and 50 at weighted average cost 3.800000.
- Two concurrent post attempts produced one successful post and one rejected transition; retrying the successful idempotency key replayed the stored result without additional stock movements.
- A database trigger injected a movement-insert failure. The API returned `DATABASE_ERROR`; the receipt remained draft, opening balances and costs were unchanged, and no receipt movements or success audit were persisted. The test removed the trigger and function in `finally`.
- Cancellation failed after consuming stock would have made accepted receipt quantity unavailable. After an explicit stock restoration, cancellation succeeded, wrote two linked `ADJUSTMENT_OUT` movements, reversed purchase-order received quantities, and recorded one cancellation audit.
- Forged restaurant/outlet query parameters did not expand the authenticated Procurement collection scope.

The trigger was created only in the disposable acceptance database; no application fail switch or production database object was added.

## Live-browser acceptance

Used the built Angular client with API mocks disabled, the compiled backend, and the PostgreSQL-backed runtime. The browser flow:

1. Signed in and loaded the selected organization, workspace, restaurant, and outlet.
2. Opened Inventory and observed the API-backed outlet stock.
3. Created a purchase order for 2 units at cost 4, then submitted and approved it.
4. Created and posted a goods receipt for those 2 units.
5. Verified the receipt displayed `POSTED` and the Inventory balance refreshed from 1 to 3.
6. Switched to a second outlet and verified the first outlet's Inventory items were no longer displayed.
7. Signed out and returned to the login page.

The UI submits decimal quantities/costs as strings, matching the backend validation contract.

## Regression and build verification

- `npm run server:test -- --runInBand` — **74 suites / 219 tests passed**; 21 suites / 135 tests skipped by existing opt-in gates.
- `npm test -- --watch=false` — **84/84 tests passed** in Chrome.
- `npm run server:build` — passed.
- `npm run build:client` — passed.
- `npm run build:client:pwa` — passed.
- Editor diagnostics for the changed Procurement UI, backend controller/repository, and PostgreSQL runtime test — no errors.

The client builds retain the existing initial-bundle budget warning and POS/online-ordering SCSS budget warnings.

## Scope boundaries

Replenishment remains operator-initiated. This work does not add automatic purchase-order generation, forecasting, Order/KOT inventory consumption, recipes/BOMs, menu mapping, schema changes, or realtime events. The receipt form creates a draft for the first outstanding purchase-order line; further lines can be received through subsequent receipts.

Architecture details and verified behavior are documented in [the Inventory and Procurement integration note](docs/architecture/inventory-procurement-integration.md).
