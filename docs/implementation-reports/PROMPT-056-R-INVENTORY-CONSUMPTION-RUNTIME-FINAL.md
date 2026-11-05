# Prompt 056-R — Inventory Consumption Runtime Closure

## Status

**PARTIAL**

The explicit, operator-initiated Inventory consumption path is API-backed and covered by backend, frontend, and PostgreSQL HTTP runtime tests. Consumption remains deliberately separate from Order/KOT lifecycle events: no automatic deduction, recipe/BOM, or inferred item mapping was added. The complete live-browser login/context-switch/logout acceptance and transaction rollback failure-injection acceptance have not been verified, so this report does not claim COMPLETE.

## 1. Scope and boundary

- Consumption is initiated only through `POST /api/v1/inventory/stock/consume`.
- The Inventory page loads current items, balances, categories, units, and movements from the APIs and exposes an explicit **Consume Stock** action.
- `referenceType` is optional and accepts only `MANUAL`; `referenceId` is optional traceability text, not a foreign key or proof of Order/KOT ownership.
- No Order placement, KOT creation/completion, or other lifecycle event consumes stock. No recipe/BOM or menu-item mapping is inferred.
- The API remains authoritative for item ownership, outlet scope, available balance, and the resulting ledger movement.

## 2. Backend contract and safeguards

- Consumption requires the existing outlet-scoped `inventory-stock.CONSUME` capability.
- The route authorizes against the requested outlet. The use case validates the authenticated organization/workspace/restaurant/outlet context, item restaurant, and any item-specific outlet restriction.
- Client-supplied stock quantities are not accepted as the current balance.
- Positive quantities are required. Insufficient on-hand stock returns `BUSINESS_RULE_VIOLATION` / HTTP 400 without a successful movement, balance update, or success audit.
- The balance update, `SALE_CONSUMPTION` movement, idempotency result, and `STOCK_CONSUMED` audit are written in the same Sequelize transaction.
- `Idempotency-Key` is limited to 1–120 non-whitespace characters. New request hashes use SHA-256; existing base64-encoded hashes remain comparable for replay compatibility. Same-key/same-payload requests replay; same-key/different-payload requests conflict.
- OpenAPI and validators describe and enforce the manual-only reference contract.

## 3. Inventory browser surface

- Inventory routes use the API-backed Inventory workspace; the old demo CRUD screen redirects into that workspace.
- Loading, empty, API error, and unauthorized/context-required states are surfaced separately.
- Switching outlet clears the previous outlet's inventory before loading the new context; consume requests use the selected application outlet.
- A successful consume refreshes stock and movements. The browser test verifies the request body, manual metadata, idempotency header, and updated stock rendering.
- The Angular tests use controlled HTTP responses. They are component acceptance tests, not a live authenticated browser run against PostgreSQL.

## 4. PostgreSQL HTTP runtime acceptance

- **Database:** a fresh disposable PostgreSQL database was created for the runtime run and removed afterward. Its generated database name was not retained in the captured command output.
- **Migrations:** applied to the fresh database before the runtime suite.
- **Command:** opt-in `Inventory consumption PostgreSQL HTTP runtime` suite in `server/tests/integration/inventory.postgres.runtime.test.ts`, run with `INVENTORY_RUNTIME=1` and `INVENTORY_RUNTIME_DATABASE_URL` targeting that fresh database.
- **Result:** 13 tests passed, 0 failed.
- The runtime matrix exercised successful movement/balance/audit persistence, same-key replay and different-payload conflict, insufficient stock, outlet and tenant isolation across Org A/A1/A2 and Org B/B1, forged context/header rejection, and concurrent consumption of 6 + 6 units against stock of 10.
- The test used `.com` fixture email addresses after login validation rejected the initial `.test` fixtures.
- The first runtime attempts exposed that base64-encoded request JSON could exceed the idempotency table's `VARCHAR(200)` for ordinary consume payloads. SHA-256 request hashing fixed the limit; the successful fresh-database run passed after that change.
- **Rollback failure injection:** not verified. The current test harness has no safe supported injection point between the balance update and transaction commit.

## 5. Regression tests and builds

| Command / suite | Result |
| --- | --- |
| `npm run server:test` | Passed: 74 suites, 216 tests; 21 suites and 134 tests skipped by existing gates |
| `npm run server:build` | Passed |
| `npm test -- --watch=false` | Passed: 77/77 Angular tests in Chrome 154 |
| Inventory PostgreSQL HTTP runtime suite | Passed: 13/13 against a fresh disposable PostgreSQL database |
| `npm run build:client` | Passed |
| `npm run build:client:pwa` | Passed |

Both client builds report configured budget warnings: initial bundle 872.23 kB against 500 kB, POS stylesheet 5.54 kB against 5 kB, and online-ordering stylesheet 5.22 kB against 5 kB. These warnings were not changed as part of this scope.

## 6. Acceptance not verified

- No live-browser login → outlet switch → consume → logout flow was run against the PostgreSQL-backed application. Angular HTTP component tests verify rendering, outlet-switch clearing/request scoping, consume submission, and post-consume refresh, but do not establish that full live-browser flow.
- Rollback after an injected failure inside the database transaction was not tested.
- The generated disposable database name is not present in the retained run output.
- Consumption references remain manual traceability only; no Order/KOT ownership is validated or claimed.
- No consumption realtime event is emitted; the UI refreshes from the API.

## 7. Prompt 057 readiness

**PARTIAL / NOT READY for claiming full runtime closure.** The explicit consumption contract and fresh-PostgreSQL runtime coverage are in place. Complete the live-browser context/logout acceptance and add a supported safe rollback-failure test before marking this runtime closure COMPLETE. Any future automatic Order/KOT consumption remains a separate product/backend contract requiring source ownership and item/quantity mapping decisions.
