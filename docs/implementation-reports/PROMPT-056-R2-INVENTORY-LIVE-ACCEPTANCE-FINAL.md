# Prompt 056-R2 — Inventory Live Browser & Transaction Closure

## Status

**COMPLETE**

The existing explicit operator-initiated Inventory consumption contract now has live-browser acceptance against the compiled production-config Angular artifact and a fresh PostgreSQL database. Database evidence confirms the balance, single movement, idempotency record, audit actor, outlet, and restaurant. The browser/API retry, conflict, context-switch, forged-context, logout, runtime regression, and PostgreSQL rollback checks passed. No Order/KOT deduction, recipe/BOM, menu mapping, new production API, realtime event, or production rollback hook was added.

## 1. Live runtime environment

| Setting | Value |
| --- | --- |
| Backend | `http://localhost:3000` — compiled server started from `dist/server/server.js` |
| Frontend | `http://localhost:4201` — static serving of the Angular production build artifact at `dist/client/browser` |
| PostgreSQL | Fresh disposable database `restaurant_056r2_1791211671918`, local PostgreSQL port 5432 |
| Migration state | All migrations `001-create-tenancy` through `028-create-kitchen` applied |
| Backend environment | `NODE_ENV=test`, database selected through `DB_NAME`, CORS origin `http://localhost:4201` |
| Frontend runtime config | `http://localhost:3000/api/v1`, API mocks disabled; optimized production/PWA bundle |
| Test user | `inventory.acceptance@example.com`, user ID `80000000-0000-4000-8000-000000000001`; disposable operator with Inventory read and consume grants |
| Organization | `R2 Acceptance Organization` — `10000000-0000-4000-8000-000000000001` |
| Workspace | `R2 Acceptance Workspace` — `20000000-0000-4000-8000-000000000001` |
| Restaurant | `R2 Acceptance Restaurant` — `30000000-0000-4000-8000-000000000001` |
| Outlets | A1 `40000000-0000-4000-8000-000000000001`; A2 `40000000-0000-4000-8000-000000000002` |

Credentials and signing secrets were not written into the report or command output. API mocks were disabled; all Inventory data and commands used the running backend and PostgreSQL.

## 2. Browser login

Using the browser against the compiled frontend:

- The operator signed in through the actual login form.
- `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `GET /api/v1/auth/context-options`, and `GET /api/v1/auth/capabilities` returned 200.
- The authenticated application shell displayed the organization and authorized workspace/restaurant/outlet selectors.
- A1 was selected from the backend-provided outlet options before opening Inventory.

## 3. Inventory API-backed loading

The Inventory screen rendered the seeded PostgreSQL item `R2 A1 Rice`, category `Acceptance Goods`, unit `ea`, on-hand balance `10`, and its opening movement. The live browser observed successful responses for:

- `GET /api/v1/inventory/items` — 200
- `GET /api/v1/inventory/categories` — 200
- `GET /api/v1/inventory/units` — 200
- `GET /api/v1/inventory/stock` — 200
- `GET /api/v1/inventory/movements` — 200

The item and stock requests included the selected outlet ID in their query parameters. The API request was authenticated; PostgreSQL later recorded the authenticated user as the consumption actor. No demo or mock rows appeared.

## 4. Live Consume Stock

- Item: `R2 A1 Rice` (`70000000-0000-4000-8000-000000000001`)
- Outlet: A1
- Initial stock: **10 ea**
- Consumed quantity: **2 ea**
- Reference type: `MANUAL`
- Reference ID: `R2-LIVE-CONSUME-001`
- Browser API result: HTTP **201**
- UI result: **“Stock consumption recorded.”**
- Refreshed UI stock: **8 ea**

## 5. PostgreSQL balance verification

The post-browser PostgreSQL query joined the item, stock balance, outlet, and restaurant. It confirmed A1 on-hand and available balances of **8.000000**, down from 10.000000, and A2 balance remained **7.000000**.

## 6. Movement verification

Exactly one `SALE_CONSUMPTION` movement exists for the browser operation:

- Movement ID: `68de6dc0-608e-48c8-bff0-f539719e7b20`
- Quantity: `2.000000`
- Balance before/after: `10.000000` → `8.000000`
- Reference: `MANUAL` / `R2-LIVE-CONSUME-001`
- Outlet and restaurant: A1 / `R2 Acceptance Restaurant`
- Authenticated actor: `80000000-0000-4000-8000-000000000001`

The opening movement remains separate; the browser operation produced no duplicate consumption movement.

## 7. Audit verification

PostgreSQL contains exactly one successful `STOCK_CONSUMED` audit for the deterministic reference. It identifies the movement above as the resource, the authenticated test user as actor, A1 as the outlet scope, the restaurant, quantity `2`, and `MANUAL` reference metadata.

## 8. Idempotency

The browser-generated idempotency key was `0daaadf4-1a2d-4fff-92b7-a4b44a9a56b4`.

- Repeating the same payload and key through the authenticated browser/API returned HTTP 201 with the same movement ID and balance; no second deduction or movement occurred.
- Reusing the same key with quantity changed from 2 to 3 returned HTTP **409** / `RESOURCE_CONFLICT`.
- PostgreSQL contains one matching idempotency record and one logical consumption movement.

## 9. Context switching

- Switching A1 → A2 cleared the A1 item from the visible Inventory view before the A2 result was rendered.
- The A2 item request and stock request used outlet ID `40000000-0000-4000-8000-000000000002`; A2 showed `R2 A2 Beans` at **7 ea**, with no A1 item displayed.
- An authenticated attempt to consume the A1-only item while A2 was selected was rejected with HTTP **400** / `VALIDATION_ERROR` (“Inventory item belongs to a different outlet.”).
- PostgreSQL confirms that rejected attempt created no movement, success audit, or idempotency record.
- Switching back to A1 reloaded `R2 A1 Rice` at **8 ea** and did not show the A2 item.

## 10. Forged context

With the same authenticated identity, browser-origin API requests altered each tenant header individually to a foreign organization/workspace/restaurant/outlet. Each request returned **403 / `FORBIDDEN`**:

- `X-Organization-Id`
- `X-Workspace-Id`
- `X-Restaurant-Id`
- `X-Outlet-Id`

The outcome is enforced by the backend; it does not rely only on Angular capability guards.

## 11. Logout

The operator used the shell’s **Sign out** action. The browser returned to login, removed the refresh-token entry and all session/local storage entries after clearing the test-only captured-key value, and displayed no Inventory item or active context. Navigating back to `/inventory` redirected to `/login?returnUrl=%2Finventory`. No token appeared in the URL.

## 12. PostgreSQL runtime regression

The opt-in PostgreSQL HTTP suite in `server/tests/integration/inventory.postgres.runtime.test.ts` passed **14/14** against the migrated disposable PostgreSQL database. It retains coverage for persisted balance/ledger/audit, replay and conflict, insufficient stock, concurrency, cross-outlet and cross-tenant access, forged headers, and now rollback. Runtime fixture email addresses include per-run UUID suffixes so repeated executions do not accidentally authenticate a prior run’s same-address user.

The concurrency case still verifies two simultaneous 6-unit consumes against stock 10 cannot oversell: one succeeds, one is rejected, and final on-hand stock is 4.

## 13. Rollback architecture review

The use case runs consumption in a managed Sequelize transaction. The same transaction object is supplied to idempotency lookup/create/result-link, item/balance reads and balance update, movement creation, and audit recording. Repository scope lookups are read-only; no stock, ledger, audit, or idempotency mutation is performed outside the transaction.

Unit tests assert the shared transaction object across these calls and verify that a repository failure after the balance update prevents success audit/result-link operations and invokes rollback.

## 14. Rollback result

The PostgreSQL runtime suite injects a deterministic database failure without adding any production code path: in the disposable test database only, a temporary `BEFORE INSERT` trigger rejects the tagged movement after the balance update has been issued. The API returns **503 / `DATABASE_ERROR`**. PostgreSQL then confirms:

- Balance remains `10.000000`.
- No `SALE_CONSUMPTION` movement exists.
- No `STOCK_CONSUMED` success audit exists.
- No idempotency success record exists.

The test removes the trigger and function in `finally`; a final database query confirmed there was no leftover trigger. No environment switch, endpoint, hidden header, production-only throw, or other rollback backdoor was introduced.

## 15. Security review

The requested security checks found no bypass in the reviewed Inventory consume flow:

- The client sends an operation and refreshes from the API; it does not supply an authoritative balance or mutate stock locally.
- `inventory-stock.CONSUME` remains enforced by backend authorization.
- Outlet-restricted inventory, restaurant ownership, and authenticated context are checked by the backend.
- Browser/API attempts across outlets were denied; the PostgreSQL suite also covers cross-restaurant, cross-workspace, and cross-organization cases.
- Altered tenant headers were rejected by the backend with 403.
- References are `MANUAL` traceability only; no Order/KOT ownership is accepted or asserted.
- No sensitive token appeared in the URL; logout cleared authenticated browser state.
- Rollback injection exists only as a temporary test-database trigger, removed by the test, with no production backdoor.

## 16. Regression tests

| Command / suite | Result |
| --- | --- |
| `npm run server:test` | Passed: 74 suites, 217 tests; 21 suites and 135 tests skipped by existing gates (95 suites / 352 tests total) |
| `npm test -- --watch=false` | Passed: 77/77 Angular tests in Chrome 154 |
| Inventory PostgreSQL HTTP runtime suite | Passed: 14/14 |
| Focused Inventory use-case suite | Passed: 8/8, including shared-transaction and injected repository-failure rollback assertions |

## 17. Builds

| Command | Result |
| --- | --- |
| `npm run server:build` | Passed |
| `npm run build:client` | Passed |
| `npm run build:client:pwa` | Passed |

## 18. Known warnings

Both client builds completed with the configured warnings:

- Initial bundle: **872.23 kB** against the 500 kB warning budget.
- POS stylesheet: **5.54 kB** against the 5 kB warning budget.
- Online-ordering stylesheet: **5.22 kB** against the 5 kB warning budget.

No budgets were increased.

## 19. Remaining limitations

- Inventory movement references remain free-form traceability strings; only `MANUAL` is accepted. The API does not represent or validate an Order/KOT relationship.
- No inventory-consumed realtime event is emitted; the page refreshes after the API response.
- The local browser acceptance used a production-built frontend artifact with a local HTTP API/runtime configuration and a test-mode backend; it was not a deployed HTTPS environment.
- The disposable database was removed after evidence collection.

## 20. Automatic Order/KOT consumption

**NOT IMPLEMENTED.** No Order/KOT placement or completion event consumes stock. Recipe/BOM and menu-to-inventory mapping remain separate product/backend decisions; no inferred item or quantity behavior was added.

## 21. Prompt 057 readiness

**READY — Prompt 056’s existing explicit operator-consumption contract and its live acceptance gaps are closed.** This report stops at Prompt 056-R2 as requested; no Prompt 057 work was started.
