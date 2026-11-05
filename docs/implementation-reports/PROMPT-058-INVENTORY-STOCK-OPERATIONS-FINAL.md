# Prompt 058 — Inventory Stock Operations

**Status: PARTIAL**

## Outcome

Expanded the active Inventory workspace with API-backed stock balances, explicit adjustments, paginated movement history, and Goods Receipt traceability. Hardened Inventory collection and movement-detail tenant scoping, and prevented adjustments and transfers from consuming reserved stock.

The required live-browser acceptance was not completed in this environment, so this prompt is reported as PARTIAL rather than COMPLETE.

## Implementation

- The Stock workspace reads persisted on-hand, reserved, available, and average unit cost values. Availability and low-stock status use the authoritative available balance; no estimated total stock valuation is shown.
- Added inbound/outbound stock adjustments with reason and optional notes, unit cost for additions, batch, lot, and expiry metadata. Successful adjustments refresh stock and movement history; errors are surfaced without refreshing stale stock.
- Added movement history with item, type, reference, date, batch, lot, and actor filters; newest-first pagination; and details for balance changes, costs, reason, references, traceability metadata, outlet, actor, and notes.
- Movement records link to Procurement only for `GOODS_RECEIPT` references with a receipt ID.
- Collection queries are forcibly scoped to authenticated restaurant/outlet context. Movement details outside that context are not returned.
- Outbound adjustments and transfers preserve reserved quantities. Transfers update destination average cost using weighted costing.
- Added regression coverage for balance mapping, filters, pagination, adjustments, receipt links, failures, reserved-stock handling, transfers, query-scope enforcement, and foreign movement details.

## PostgreSQL acceptance

The fresh-database Inventory and receipt runtime suites passed **25/25 tests**. The acceptance covered adjustments, reserved-stock protection, transfers and weighted costing, forged collection filters, foreign movement detail requests, and receipt posting/cancellation behavior.

The full backend regression suite passed **219 tests** across **74 suites**, with **138 tests** skipped by existing opt-in gates. The backend TypeScript build passed.

## Client verification

- Focused Inventory component tests: **5/5 passed**.
- Full Angular suite: **91/91 passed**.
- `npm run build:client`: passed.
- `npm run build:client:pwa`: passed.

Both client builds still report the 500 kB initial-bundle budget warning and stylesheet budget warnings for Inventory (**5.62 kB**, 621 bytes over the 5.00 kB budget), POS (**5.54 kB**, 545 bytes over), and online ordering (**5.22 kB**, 225 bytes over). These are build warnings, not build failures.

## Live-browser acceptance — not verified

The browser acceptance against a production client, compiled API, and PostgreSQL was not run. The Prompt 058 database identifiers recorded by the previous run were absent from the available local PostgreSQL catalog, and no authenticated seeded runtime was available to exercise the new Inventory workflows end to end. Accordingly, no live-browser result is claimed.

The local PostgreSQL cluster used to check availability was stopped after inspection. The named temporary database-name marker was removed. The two previously recorded Prompt 058 databases were not present in the available cluster to drop.

## Scope limits

- No stock-count or reconciliation workflow is exposed; corrections use explicit adjustments.
- Batch, lot, and expiry are movement metadata, not a separate stock-lot subsystem or expiry-management workflow.
- The exposed API provides no movement edit/delete operation; no database-level immutability guarantee is claimed.
- Order/KOT lifecycle consumption, recipes/BOMs, forecasting, and AI remain out of scope.

See [Inventory Stock Operations](docs/architecture/inventory-stock-operations.md) and [Inventory Architecture](docs/architecture/inventory.md) for the supported behavior and limitations.
