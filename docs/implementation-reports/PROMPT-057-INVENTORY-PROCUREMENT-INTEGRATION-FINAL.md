# Prompt 057 — Inventory and Procurement Integration

**Status: PARTIAL**

## Delivered

- Connected posted goods receipt accepted quantities to the existing Inventory balance and movement records within the same Sequelize transaction as Procurement posting.
- Added weighted-average-cost updates and persisted `PURCHASE_RECEIPT` movements referencing the goods receipt, with accepted quantity and available batch/lot/expiry/actor metadata.
- Connected cancellation of a posted receipt to stock reversal through `ADJUSTMENT_OUT`; cancellation is rejected when the accepted quantity is no longer available.
- Added goods-receipt creation validation that its purchase order belongs to the same restaurant and outlet.
- Extended Procurement post audit details to include the generated stock movements.
- Added focused unit coverage and PostgreSQL runtime assertions.

## Verification

- `npm run server:test -- --runInBand server/tests/unit/procurement.use-cases.test.ts server/tests/unit/openapi.procurement.test.ts` — **passed**, 2 suites / 8 tests.
- `npm run server:build` — **passed**.
- Editor diagnostics for changed backend and test files — **no errors**.
- The PostgreSQL runtime assertion was added to `server/tests/integration/reporting.timezone.postgres.runtime.test.ts` but was **not run**; no live PostgreSQL acceptance result is claimed.

## Remaining acceptance gaps

- The Procurement browser components and service remain demo-backed and do not call the supported Procurement APIs. Consequently, live browser acceptance from Inventory low-stock review through purchase-order creation, receipt creation, posting, and refreshed stock is not complete.
- A fresh PostgreSQL runtime run is still required to verify persisted stock balance, movement, audit, idempotency, and transaction rollback behavior for the new receipt integration.

The verified server contract, scope, cancellation semantics, and current UI boundary are documented in [the Inventory and Procurement integration architecture](docs/architecture/inventory-procurement-integration.md). No automatic purchasing, Order/KOT stock deduction, recipe/BOM, forecasting, or new realtime behavior was added.
