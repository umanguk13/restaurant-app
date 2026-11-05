# Prompt 101-RV — Catalog Runtime Verification and Defect Closure

## 1. Final status

**`PARTIALLY_IMPLEMENTED` — runtime acceptance blocked; CORE-02 remains open**

The available source, unit-test, type-check, Angular component-test, and
production-build checks provide limited regression evidence. PostgreSQL target
isolation could not be established, so no database connection, migration,
fixture, cleanup, database-backed integration test, or authenticated
browser-to-PostgreSQL workflow was performed. The mandatory acceptance gate is
not met. This report does not accept CORE-02, Prompt 101/101-R, or Batch 01.

## 2. Initial Git state and safeguards

- Branch: `main`.
- Revision: `c71413f7644e1110b88be69b92ea6415c8b63a53`.
- Staging area: empty.
- The worktree was already extensively modified and contained untracked user
  work before this verification. No unrelated changes were reverted.
- No reset, clean, stash, discard, stage, commit, or push was performed.
- Current environment: Windows; Node.js `v24.22.1`; npm `11.5.2`.

## 3. Objective and inspected evidence

This verification covered migration 037 registration and source, migration
runner behavior, catalog/order/kitchen implementation and focused unit tests,
menu/POS/orders/KOT Angular tests, current database configuration, previous
Prompt 101 and 101-R reports, catalog architecture documentation, roadmap,
tracker, and repository test/browser dependencies.

No new catalog features or unrelated P0 modules were started. A
repository-managed Playwright package and config exist under
`infrastructure/browser-tests/`; its current acceptance spec covers
restaurant/outlet administration, not catalog pricing, variants, modifiers,
or POS order creation. Angular/Karma component tests are not authenticated
browser acceptance.

## 4. PostgreSQL target identity and safety

The root `.env` identifies the configured target as:

| Property | Configured value |
|---|---|
| Host | `localhost` |
| Port | `5432` |
| Database | `resturant-app` |
| Database user | `postgres` |
| Configuration source | Root `.env` |

This identifies a local development target, not a dedicated test database.
Its ownership, isolation, disposable status, and existing contents were not
verified. Whether it contains user, production, or other persistent data is
**unknown**. No database connection was made and no credential or secret value
was displayed or recorded.

Before resuming database work, provide and independently verify a fresh,
dedicated disposable PostgreSQL target with a uniquely scoped database and
non-production test role. Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and
`DB_PASSWORD` (or an explicitly approved `DATABASE_URL`), and provide
non-secret evidence of host/container/project identity, database ownership,
isolation, and absence of retained user/production data. Do not rely on an
unverified fallback or shared development database.

## 5. Migration 037

Migration 037 is registered as `037-complete-catalog-pricing-variants`.
Source inspection shows it creates `menu_item_variants` and
`restaurant_catalog_pricing`, adds variant references and order-item variant
snapshot columns, changes default-price indexes to account for variants, and
replaces the availability uniqueness constraint with a partial assignment
index.

| Required evidence | Result |
|---|---|
| Initial migration history/schema | `NOT_RUN` — target was not verified safe. |
| Execute `npm run server:migrate` | `NOT_RUN` — no database connection. |
| Verify migration 037 exactly once and inspect runtime schema | `NOT_RUN`. |
| Existing catalog/order readability | `NOT_RUN` against PostgreSQL. |
| Rollback/reapplication | `NOT_RUN`. |

The repository's `npm run server:migrate:down` calls `MigrationRunner.down()`,
which iterates all recorded migrations in descending name order and invokes
each `down`, not just migration 037. This is a full rollback operation and was
not run. The matching `up` command reapplies all missing migrations. No
rollback command was invented, and no data-destructive rollback was attempted.

## 6. PostgreSQL integration and pricing-mode scenarios

The repository includes a gated POS-to-Orders PostgreSQL runtime suite
(`POS_ORDERS_RUNTIME=1`) from the earlier order workflow. It was not run
because it requires a database connection and fixture creation. Its existing
baseline cases do not verify the new pricing modes, variant/modifier
configuration, and catalog snapshot requirements in this prompt. Database
persistence/reload, constraints, indexes, transaction behavior,
effective-price queries, or order snapshots were not verified against
PostgreSQL.

`COMMON_WITH_OVERRIDES` and `INDEPENDENT_OUTLET` cases were not exercised
through PostgreSQL or order creation in this run. Focused unit tests passed,
but do not establish the requested common-price/override, missing-price,
independent-outlet, or resulting order-price runtime scenarios.

## 7. Outlet assignment and availability

The repository source filters outlet-context catalog results to currently
available explicit assignments and applies availability-window conditions
before item pagination. The initial focused test run exposed an obsolete
assertion expecting a negative-availability exclusion query, while the
implementation uses a positive assignment allow-list. The test was updated to
assert the existing allow-list behavior; no application behavior was changed.
The rerun passed. Database-backed assignment, removal, disable/re-enable,
multi-outlet, and unavailable-item behavior remain unverified.

## 8. Variants, modifiers, authorization, and tenant isolation

Focused unit tests cover portions of catalog use cases, order behavior,
pricing, and KOT behavior; the exact run is recorded below. They do not prove
PostgreSQL persistence for variants/modifiers, all selection bounds, ownership
constraints, tenant isolation, or backend enforcement for cross-restaurant,
cross-tenant, and unauthorized outlet price/assignment/modifier operations.
Those runtime/API security scenarios were not run.

## 9. POS, Orders, KOT/KDS, and snapshot integrity

The Angular POS, Orders, and Kitchen component/service tests passed, and
backend catalog/order/kitchen unit tests passed after correcting the stale
availability assertion. These checks do not constitute a real API-backed
POS-to-order-to-KOT workflow. POS outlet switching, missing-price rejection,
variant/modifier enforcement against PostgreSQL, order monetary snapshots,
KOT/KDS details, and preservation of historical snapshots after catalog edits
remain unverified at runtime.

## 10. Authenticated browser acceptance

- Framework discovery: the existing
  `infrastructure/browser-tests/playwright.config.cjs` config uses
  `@playwright/test`. Its current acceptance spec is for restaurant/outlet
  administration and contains no catalog scenarios.
- Angular Chrome Headless result: 48 component/service tests passed; this is
  not an authenticated end-to-end browser run.
- Restaurant administrator login, outlet selection, catalog editing,
  multi-outlet assignments/pricing, POS order submission, KOT/KDS, reload,
  unauthorized access, and browser persistence: `NOT_RUN`.
- Browser run identifier: none; no authenticated browser run occurred.
- Reason not run: no approved disposable PostgreSQL target; catalog-specific
  scenarios are not present in the existing browser spec.

## 11. Defects and corrections

No runtime application defect was established because database/runtime
acceptance could not safely proceed. The backend unit suite initially failed
because `catalog.pos-availability.test.ts` expected the prior negative
filter, which did not match the current explicit-assignment allow-list and
availability-window query. The test now checks for an enabled assignment
allow-list before pagination. All 58 selected backend tests passed on rerun.
No production code was changed.

## 12. Validation commands and results

Environment: Windows, Node.js `v24.22.1`, npm `11.5.2`, Jest, Angular CLI,
Chrome Headless `156.0.0.0`.

- Backend type-check/build: `npm run server:build` — exit 0.
- Backend focused tests, initial run:

  ```powershell
  npm run server:test -- --runInBand --testPathPatterns="unit/(catalog|orders|kitchen)"
  ```

  Exit 1; **9 suites, 57 tests passed and 1 failed assertion** in the stale
  availability expectation.
- Backend focused tests, final run: the exact command above — exit 0;
  **9 suites, 58 tests passed**.
- Database-disabled HTTP route tests:

  ```powershell
  npm run server:test -- --runInBand --testPathPatterns="integration/(catalog.routes|orders.routes|kitchen.routes)"
  ```

  Exit 0; **3 suites, 3 tests passed**. These verify fail-closed responses
  when the database is unconfigured; they are not database-backed API tests.
- Angular menu/POS/orders/kitchen component tests:

  ```powershell
  npm test -- --watch=false --browsers=ChromeHeadless --include=client\src\app\features\menu\menu.service.spec.ts --include=client\src\app\features\menu\menu-crud.component.spec.ts --include=client\src\app\features\pos\pos.component.spec.ts --include=client\src\app\features\kitchen\kitchen.service.spec.ts --include=client\src\app\features\kitchen\kitchen.component.spec.ts --include=client\src\app\features\orders\orders.service.spec.ts --include=client\src\app\features\orders\orders.component.spec.ts
  ```

  Exit 0; **48 tests passed**. This is component/service evidence only.
- Angular production build:

  ```powershell
  npm run build:client:pwa -- --output-path 'C:\Users\umang\.copilot\session-state\f1aa0d73-3c46-454e-85e3-88e46f7584a4\files\prompt101rv-client-build'
  ```

  Exit 0. The initial JavaScript bundle and four component styles exceeded
  warning budgets; no build error. Output was outside the repository.
- `git diff --check` — exit 0; existing LF/CRLF working-copy warnings only.
- PostgreSQL integration, migration/runtime, authenticated browser, and full
  regression suite — `NOT_RUN`; no safe database target was available.

## 13. Files changed for Prompt 101-RV

- `server/tests/unit/catalog.pos-availability.test.ts` — align the regression
  assertion with current explicit-assignment allow-list behavior.
- `docs/architecture/catalog.md` — clarify the outlet assignment/window
  filter and record the precise verification limitation.
- `docs/restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md` — record
  evidence and keep CORE-02 partial.
- `docs/ai-workflow/BATCH-TRACKER.md` — record this standalone prompt as
  `BLOCKED`, without consuming or approving a Batch 01 slot.
- This report.

## 14. Remaining blockers and acceptance recommendation

- No verified disposable PostgreSQL target; migration 037 and runtime
  integration requirements remain unmet.
- No authenticated browser-to-PostgreSQL run or browser run identifier.
- Migration rollback cannot be tested safely against an unknown target; the
  registered down command rolls back every recorded migration.
- Production build has existing bundle/style budget warnings.
- CORE-02 must remain `PARTIALLY_IMPLEMENTED`; do not recommend `COMPLETE`.
- No Batch 01 approval or completion is implied.

## 15. Next recommended P0 module and stop

First unblock CORE-02 by providing an ownership-checked disposable PostgreSQL
target and an approved authenticated browser test setup. Do not begin another
module as part of this prompt. If the user later chooses to move to an
independent P0 module after explicitly deferring CORE-02 runtime acceptance,
CORE-03 (user and role administration) is a roadmap candidate, subject to its
own approved prompt and prerequisites.

This verification is complete to the extent safely possible. Stop here for
user review; no database, browser, or new P0 work has been started.
