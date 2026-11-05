# Prompt 060 — Final Recipe/BOM Foundation Acceptance

## 1. Status

**COMPLETE** — the Prompt 060-R2 authorization closure now evidences the exact recipe capability matrix, per-action API/UI denials, live role-permission revocation and restoration, and stale-state clearing. See [Section 29](#29-prompt-060-r2-authorization-closure).

## 2. Scope

Added outlet-scoped recipe versions and components, deterministic theoretical consumption preview, transactional audit, API authorization, and an Inventory Recipes workspace. No Order/KOT/POS/KDS consumption linkage or stock mutation was introduced.

## 3. Runtime

- Database: `restaurant_060_runtime_20261007_1115` (fresh disposable PostgreSQL database)
- Backend: compiled `dist/server/server.js`, `http://127.0.0.1:3000`
- Frontend: production/PWA artifact from `dist/client/browser`, served locally on port 4301 for browser attempt
- API mocks: disabled
- PostgreSQL readiness: HTTP 200

## 4. Migration Status

30 migrations applied, including migration 030; zero pending migrations.

## 5. Persistence Model

Added `inventory_recipes` and `inventory_recipe_components` with recipe versions, outlet scope, status/effective dates, yield, component quantities, waste, unit snapshots, and converted base quantities. Database constraints enforce positive values and one active version per menu item/outlet.

## 6. Version Lifecycle

Draft creation and update, activation, and archival are wired. Updating non-draft versions is rejected. Activating a new version archives the existing active version in the same transaction.

## 7. Tenant Scope

Repository queries scope recipes by the authenticated restaurant and outlet. A PostgreSQL runtime check confirmed a recipe could not be fetched from another outlet. A forged outlet query is rejected by validation; a forged outlet context header returned HTTP 403.

## 8. Ownership Validation

Draft creation validates active restaurant-owned menu items, active inventory items available to the selected outlet, and active restaurant-owned units. Activation revalidates menu availability, component ownership, and unit compatibility. A dedicated cross-restaurant menu/item rejection case was not separately exercised in this runtime.

## 9. Outlet Availability

An explicit unavailable menu-item row for the selected outlet blocks recipe creation and activation. No outlet-specific fallback recipe behavior was added.

## 10. Unit Conversion

Runtime fixture: 500 g converted to 0.5 kg using the restaurant's active gram-to-kilogram chain. Cross-dimension conversions and missing/cyclic conversion chains are rejected by the application validation.

## 11. Waste Calculation

For a yield of one, 500 g of rice, 10% waste, and a preview quantity of two, the service returned 1,100 g (1.1 kg base quantity). Decimal arithmetic and normalized output are deterministic.

## 12. API Surface

Added outlet-scoped list/detail, create, draft update, activate, archive, and theoretical preview routes. OpenAPI paths and request schemas are registered.

## 13. Authorization

READ, MANAGE, and PREVIEW are distinct outlet capabilities. Authenticated HTTP runtime tests passed with a role granted those capabilities. An unauthorized outlet context was denied; no authorization policy was weakened.

## 14. Audit

Recipe create and activation wrote audit rows. An injected audit-write failure rolled back recipe creation in PostgreSQL, proving mutation/audit transaction atomicity.

## 15. Activation Concurrency

Two concurrent activation requests for versions of the same menu item/outlet completed with exactly one active and one archived version. The partial unique index provides a database invariant as a second line of defense.

## 16. Preview Contract

Preview returns theoretical component requirements, `theoreticalOnly: true`, and `stockMutated: false`. Only active recipes can be previewed.

## 17. No-Stock-Mutation Evidence

Authenticated API preview left the stock balance's on-hand and available quantities unchanged. The matching item had zero stock movements before and after preview. The test fixture included 12 on-hand, 2 reserved, and 10 available.

## 18. Orders/KOT/POS/KDS Boundary

No automatic consumption, reservation, purchasing, or other stock mutation was added to order, kitchen-ticket, POS, or KDS flows. Recipes remain a theoretical foundation only.

## 19. Inventory UI

Added a capability-aware Recipes tab with draft editing, version actions, and theoretical preview display. Outlet changes clear recipe/editor/preview state. Component and backend tests cover state reset and preview flags.

## 20. Production Browser Acceptance

**PARTIALLY PASSED** on the rebuilt production/PWA artifact served at `http://127.0.0.1:4305`, with API mocks disabled and authenticated PostgreSQL-backed APIs:

- A1 signed in, selected OUTLET-A, opened Inventory → Recipes, created and activated a draft, and generated a preview for quantity 2. The UI reported “Theoretical only — stock was not mutated”; the API returned the expected 200 g requirement for 100 g per yield.
- A second version was created through the PWA with a numeric component quantity. The request body contained `"quantity":"125"` after the client fix; activation succeeded. Authenticated API verification confirmed version 5 ACTIVE and version 4 ARCHIVED.
- After the capability-cache expiry, the A1 recipe list remained accessible and the capability endpoint was requested again.
- Switching A1 from OUTLET-A to OUTLET-B cleared the prior list and displayed only “A2 Burger Recipe” v1 ACTIVE.
- B1 authenticated and its recipe API exposed only “B1 Burger Recipe”. A1 fetching the B1 recipe returned 404; forging B1 tenant headers returned 403.
- B1’s production UI route could not load Inventory because this least-privilege identity lacks the separate Inventory Categories access required by the parent Inventory screen. Its recipe API read was verified directly; no broader permission was added to make the screen load.

The initial `/forbidden` redirects were from navigating to the dashboard, which this least-privilege fixture cannot access; direct navigation to the authorized Inventory route enabled the documented A1 workflow.

## 21. Focused Backend Tests

Recipe calculation and API/OpenAPI tests: 2 suites passed, 5 tests passed. PostgreSQL runtime/API acceptance: 1 suite passed, 7 tests passed, including transactional rollback/audit failure, preview stock immutability, forged tenant scope, cross-restaurant MenuItem/InventoryItem rejection, and activation revalidation.

## 22. Focused Client Tests

Recipe component tests: 1 suite passed, 4 tests passed, covering list/detail, theoretical-only result display, numeric-string API serialization, and context reset. Capability service tests: 1 suite passed, 7 tests passed, including cache-expiry refresh.

## 23. Full Regression Suites

- Backend: 77 suites passed, 22 skipped; 236 tests passed, 148 skipped; 384 total.
- Angular: 106 tests passed, zero failed.
- Skips are reported, not counted as passes.

## 24. Builds

- `npm run server:build`: passed.
- `npm run build:client`: passed.
- `npm run build:client:pwa`: passed.

## 25. Build Warnings

Angular warned that the initial bundle was 933.08 kB against a 500 kB warning budget. Existing component-style budget warnings were reported for Inventory (5.62 kB), POS (5.54 kB), and online ordering (5.22 kB). No build errors remained.

## 26. Remaining Blockers

**NONE.** Prompt 060-R2 closes the remaining per-action denial and live-revocation acceptance gap; evidence is recorded in Section 29.

B1’s recipe list was verified through its authenticated API. Its production Inventory UI limitation (the least-privilege B1 fixture lacks the separate Inventory Categories permission required by the parent Inventory screen) is a fixture-scope limitation, not an authorization-closure blocker. No additional permission was granted.

Do not start Prompt 061 as part of this closure.

## 27. Prompt 060 Final Status and Prompt 061 Readiness

**Prompt 060: COMPLETE. Prompt 061: READY (not started).**

The production-PWA recipe workflow and tenant isolation pass; cross-restaurant recipe ownership is rejected by PostgreSQL/API tests; and Prompt 060-R2 verifies the action-level denial/revocation requirements. Prompt 061 is ready, but was not started in this task.

## 28. Prompt 060-R Closure

### Runtime

- Database: `restaurant_060r_runtime_20261007_1730` (fresh disposable PostgreSQL runtime)
- Migrations: 30 applied; zero pending
- Backend: compiled backend at `http://127.0.0.1:3000`; health and readiness returned HTTP 200
- Frontend: production/PWA artifact from `dist/client/browser`, served at `http://127.0.0.1:4305`
- API mocks: disabled

### Production PWA Recipe Workflow

- A1 authenticated using its least-privilege fixture and accessed Inventory → Recipes at OUTLET-A.
- Activated version 4 through the UI (the first draft was created through the authenticated API during numeric-input diagnosis); after the client fix, created and activated version 5 through the UI.
- Version 5 activation succeeded; the authenticated API confirmed version 5 ACTIVE and version 4 ARCHIVED.
- Preview quantity: 2. Displayed requirement: 200 g of A1 Patty; response was theoretical-only and `stockMutated: false`.
- A1 Patty balance after preview: 20 on hand, 2 reserved, 18 available. The PostgreSQL runtime regression separately captured before/after values and verified no change or stock movement.
- After cache expiry, the app refetched capabilities and retained the authorized recipe list.

### Outlet and Restaurant Isolation

- A1 changed from OUTLET-A to OUTLET-B; prior recipe data cleared and only “A2 Burger Recipe” v1 ACTIVE was shown.
- B1 had only `inventory-recipes.READ.OUTLET`; its authenticated recipe API returned only “B1 Burger Recipe”.
- An A1 request for the B1 recipe returned 404. A forged B1 organization/workspace/restaurant/outlet context returned 403.
- B1’s production Inventory UI is not applicable with its current least-privilege role: Inventory Categories access is absent, so the parent Inventory page’s category request is denied. This fixture-scope limitation is not an authorization-closure blocker, and no additional permission was granted.

### Cross-Restaurant Ownership and Integrity

- PostgreSQL/API regression cases reject a foreign-restaurant MenuItem and a foreign-restaurant InventoryItem with HTTP 400.
- Assertions verify no recipe/component rows and no success audit or stock movement were created by rejected requests.
- Activation revalidates availability; failed activation leaves the former active version unchanged.
- A transactional audit failure rolls draft creation back.

### Authorization and Regression Results

- Scoped positive READ/MANAGE/PREVIEW behavior, forged outlet query rejection, and forged tenant-header rejection passed.
- Explicit READ/MANAGE/PREVIEW denial and live-revocation acceptance is complete; see Section 29.
- Backend full suite: 77 passed suites, 22 skipped; 236 passed tests, 148 skipped.
- Angular full suite: 106 passed, zero failed.
- Focused recipe/runtime coverage: 7 PostgreSQL runtime tests passed; 4 recipe component tests passed; 7 capability service tests passed.
- Builds: `npm run server:build`, `npm run build:client`, and `npm run build:client:pwa` passed. Angular reported existing initial bundle and component-style budget warnings.

### Result

**PARTIAL at the close of Prompt 060-R** — production workflow and cross-restaurant ownership rejection were evidenced; per-action authorization denial/revocation remained unverified at that checkpoint. This historical result is superseded by the Prompt 060-R2 closure below.

## 29. Prompt 060-R2 Authorization Closure

### Runtime

- Database: `restaurant_060r2_runtime_20261007_2030` (fresh disposable PostgreSQL runtime)
- Migrations: 30 applied; zero pending
- Backend: compiled backend at `http://127.0.0.1:3000`; readiness returned HTTP 200 with PostgreSQL connected
- Frontend: production/PWA artifact from `dist/client/browser`, served at `http://127.0.0.1:4305`
- API mocks: disabled
- Browser context: Recipe R2 Organization A / Workspace A / Restaurant A / OUTLET-A1
- Cleanup: both acceptance servers were stopped; the disposable database was dropped and verified absent after acceptance.

### Effective Capability Matrix

The authenticated `GET /auth/capabilities` response was compared against each fixture user's exact recipe grants:

| Identity | Effective `inventory-recipes` capabilities |
|---|---|
| FULL | READ, MANAGE, PREVIEW (OUTLET) |
| READ_ONLY | READ (OUTLET) |
| READ_PREVIEW | READ, PREVIEW (OUTLET) |
| NONE | none |
| MANAGE_WITHOUT_READ (API regression identity) | MANAGE (OUTLET) |

MANAGE remains independently enforced by its existing endpoint policy: the MANAGE-only API identity can create through the MANAGE-protected endpoint but cannot list recipes (HTTP 403). This is documented behavior, not a policy change.

### UI Authorization

- FULL created and activated `R2 Test Burger Recipe` v1 in the production PWA. Its preview showed the 100 g theoretical requirement and “Theoretical only — stock was not mutated.”
- READ_ONLY could list and select the recipe; New draft, Archive/Activate, and Calculate preview controls were absent.
- READ_PREVIEW could list and preview the recipe, with no mutation controls. Preview succeeded and remained theoretical-only.
- NONE could open the Recipes tab but saw “You do not have permission to read recipes for this outlet”; no recipe list or mutation/preview controls were exposed.

### API Denials and Integrity

The PostgreSQL-backed authorization runtime test verified:

- NONE: recipe list, detail, and preview denied with HTTP 403.
- READ_ONLY: list/detail allowed; create, update, activate, archive, and preview denied with HTTP 403.
- READ_PREVIEW: list/detail/preview allowed; create denied with HTTP 403.
- MANAGE_WITHOUT_READ: create allowed by MANAGE; list denied with HTTP 403.
- After denied mutations, recipe statuses, stock on-hand/reserved/available balances, stock-movement count, and audit-event count were unchanged.
- The unauthenticated recipe-list request returned HTTP 401 after browser sign-out.

### Live Revocation and Restoration

With FULL still signed in to the same browser tab and tenant context, the separate permission administrator used the existing role-permission API. No logout or browser-state clearing occurred between revocation/restoration cycles.

| Action | API revoke / restore | Refreshed PWA result |
|---|---|---|
| READ | DELETE HTTP 200 / POST HTTP 201 | Recipe list, editor, and preview state cleared; read-denial message shown. After restoration, recipe list and MANAGE controls returned without logout. |
| MANAGE | DELETE HTTP 200 / POST HTTP 201 | Recipe list remained; New draft and archive/mutation controls disappeared. After restoration, New draft returned without logout. |
| PREVIEW | DELETE HTTP 200 / POST HTTP 201 | Calculate preview disappeared and the displayed theoretical result was cleared; READ/MANAGE surfaces remained. After restoration, preview became available again on selecting the active recipe. |

The browser identity and A1 tenant context remained unchanged throughout the three cycles. The authorization API returned the matching effective capabilities after every revocation and restoration.

### Client State Regression

Production acceptance exposed that an in-flight capability-cache refresh could transiently look like a settled denial and clear an unsaved draft. The recipe component now waits for authorization loading to settle before clearing state, while hiding protected content during the check and displaying a checking-permissions message. A focused regression verifies draft preservation during refresh and clearing after a confirmed READ denial.

### Regression and Builds

- Focused client recipe component suite: 1 suite, 9 tests passed.
- Focused PostgreSQL recipe authorization runtime suite: 1 suite, 8 tests passed.
- Full backend suite: 77 suites passed, 22 skipped; 236 tests passed, 149 skipped (385 total tests).
- Full Angular suite: 111 tests passed, zero failed.
- `npm run server:build`: passed.
- `npm run build:client`: passed.
- `npm run build:client:pwa`: passed.
- Existing Angular bundle/style budget warnings remain; there were no build errors.

### Result

**COMPLETE** — the exact capability matrix, UI/API denials, live READ/MANAGE/PREVIEW revocation and restoration, and stale-state clearing are evidenced. Prompt 060 is complete; Prompt 061 is READY but was not started.
