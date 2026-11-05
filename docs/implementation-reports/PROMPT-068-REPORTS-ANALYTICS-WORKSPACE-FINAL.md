# Prompt 068 — Reports & Analytics Workspace

## Final status

**COMPLETE for the current Reporting API contract.** The seven supported reports and sixteen KPIs are API-backed and were verified against PostgreSQL fixtures. Authenticated production-browser acceptance covered date changes, two outlets with distinct values, empty results, restricted access, capability revocation, and logout clearing.

The status does not imply that unsupported reports or export features were added. The current OpenAPI contract has no export operation, historical sales trend, menu-item performance report, customer segmentation report, generic execution paging, or user-selected sort contract. Those remain explicitly contract-limited or missing.

## Initial audit and classifications

The initial audit is recorded in [reports-analytics-workspace-audit.md](../architecture/reports-analytics-workspace-audit.md). Before implementation, `/reports` and `/analytics` both presented hard-coded demo values, local-only filters, and synthetic charts; the active route did not call the Reporting API or enforce Reporting capabilities. A separate legacy Reports component was not routed and used unrelated legacy endpoints.

| Feature | Initial classification | Result |
|---|---|---|
| KPI cards and controlled report rows | `UI_ONLY_OR_MOCKED` | `API_INTEGRATED` |
| Date/outlet filters | `UI_ONLY_OR_MOCKED` | `API_INTEGRATED` using the authorized application context |
| Reporting route/navigation authorization | `MISSING` on the active UI route | `API_INTEGRATED`; API authorization remains authoritative |
| Trends, menu-item/category performance, customer segmentation, predictive insights | `UI_ONLY_OR_MOCKED` | `MISSING`; unsupported demo claims removed |
| Export, generic result pagination, user-selected sorting | `MISSING` / `CONTRACT_LIMITED` | Remains `CONTRACT_LIMITED`; no unsupported controls or metrics were fabricated |
| Payment refund summary | Backend calculation did not represent partial processed refunds correctly | Corrected to use processed Refund ledger rows |

## Implemented changes

- Replaced active hard-coded Analytics data with typed calls to the Reporting definitions, KPI, and controlled report execution endpoints.
- Added business-date inputs, effective date/outlet display, loading, empty, error, and unauthorized states, and stale-response cancellation when date or authorized context changes.
- Clear report state on outlet/restaurant scope changes and logout.
- Applied the existing `reporting-reports:READ` and `reporting-definitions:READ` capabilities to direct routes and navigation. Report execution continues to require backend `reporting-reports:EXECUTE`; no permissions were granted to make the UI work.
- Removed unsupported charts, percentages, insights, and demo values.
- Changed `PAYMENT_SUMMARY` refund totals to sum `PROCESSED` Refund ledger amounts by `processed_at`, business date, outlet, and payment method. Captured payment amounts remain separate; net collected is captured less processed refunds.
- Added runtime coverage for processed versus pending refunds, changed persisted order values, and CANCELLED/VOIDED order handling.

Task-scoped files:

- [analytics.component.ts](../../client/src/app/features/analytics/analytics.component.ts), [analytics.component.html](../../client/src/app/features/analytics/analytics.component.html), [analytics.component.scss](../../client/src/app/features/analytics/analytics.component.scss)
- [reporting-api.service.ts](../../client/src/app/features/analytics/reporting-api.service.ts), [analytics.service.ts](../../client/src/app/features/analytics/analytics.service.ts)
- [analytics.component.spec.ts](../../client/src/app/features/analytics/analytics.component.spec.ts), [reporting-api.service.spec.ts](../../client/src/app/features/analytics/reporting-api.service.spec.ts)
- [app.routes.ts](../../client/src/app/app.routes.ts), [navigation.service.ts](../../client/src/app/core/services/navigation.service.ts)
- [service.ts](../../server/src/modules/reporting/application/service.ts), [reporting.postgres.runtime.test.ts](../../server/tests/integration/reporting.postgres.runtime.test.ts)
- [reports-analytics-workspace-audit.md](../architecture/reports-analytics-workspace-audit.md)

No Inventory, Procurement, Payments, Customer, Orders, or Kitchen workflow implementation files were changed for this task. The worktree contained unrelated existing modifications and untracked files; they were preserved and not staged.

## APIs, authorization, and context

The UI uses the existing `/api/v1/reporting/definitions`, `/api/v1/reporting/kpis`, and `/api/v1/reporting/definitions/{id}/execute` contracts. Definitions and KPIs load under restaurant context; outlet selection is passed as the supported `outletId` filter. The backend enforces tenant context and capabilities, including `reporting-reports:READ`, `reporting-definitions:READ`, and `reporting-reports:EXECUTE`. No capability was added or broadened.

Business dates are inclusive local calendar dates. The backend resolves the outlet timezone/settings first, then restaurant timezone/settings, then UTC, and queries a half-open interval. The runtime timezone test includes records immediately before, at, and after the configured outlet-local day boundary.

## Metric definitions and persisted-data evidence

- `TOTAL_SALES` / Sales Summary gross sales sum `subtotal` for completed orders.
- `NET_SALES` / Sales Summary net sales sum completed-order `grand_total`; discounts and tax are separate fields. Average order value uses completed-order `grand_total`.
- Sales excludes CANCELLED and VOIDED orders. Order Summary reports total, completed, and CANCELLED counts; it has no separate VOIDED field, and total order count is not a completed-sales measure.
- Payment Summary reports captured payment amounts separately from refunds. Only `PROCESSED` refund rows contribute to refunded amount; pending refunds do not. Net collected is captured less processed refunds.
- Inventory Summary is a current-balance report, not a historical date-range inventory report. Customer totals are restaurant-wide; outlet filtering applies to customer-order measures.

The browser and source database were checked independently on 2026-01-01:

| Scope | Persisted source record | Browser KPI values | Sales Summary response |
|---|---|---|---|
| Reporting Outlet (`80000000-0000-4000-8000-000000000004`) | `REPORT-ORDER-1`, COMPLETED: subtotal 100.00, discount 10.00, tax 9.00, grand total 99.00 | Total Sales 100.00; Net Sales 99.00; Total/Completed Orders 1; Cancelled 0 | `grossSales: 100`, `discounts: 10`, `taxes: 9`, `netSales: 99`, `orderCount: 1`, `averageOrderValue: 99` |
| Reporting Second Outlet (`80000000-0000-4000-8000-000000000020`) | `REPORT-ORDER-SECOND`, COMPLETED: subtotal 40.00, discount 0.00, tax 4.00, grand total 44.00 | Total Sales 40.00; Net Sales 44.00; Total/Completed Orders 1; Cancelled 0 | `grossSales: 40`, `discounts: 0`, `taxes: 4`, `netSales: 44`, `orderCount: 1`, `averageOrderValue: 44` |

The database independently returned those two orders under separate outlet IDs and one CARD payment with status CAPTURED and total amount 99.00. The refund runtime fixture inserted a processed 10.00 refund and a pending 5.00 refund against that payment; the executed Payment Summary response was `capturedAmount: 99`, `refundedAmount: 10`, and `netCollectedAmount: 89`. The test removes its temporary refund rows in `finally`.

The added mutation runtime test changes a persisted completed order's subtotal and grand total and then re-executes Sales Summary; the response changes to 125.00 gross and 124.00 net. It also adds CANCELLED and VOIDED records in the date range and verifies neither contributes to sales, while only CANCELLED contributes to the cancellation count. The fixture rows and changed source values are restored/removed after assertions.

## Runtime and browser acceptance

Runtime requests were made against freshly migrated disposable PostgreSQL databases with `REPORTING_RUNTIME=1`. The compiled backend and production Angular/PWA artifact were served locally without API mocks for business operations.

| Check | Evidence |
|---|---|
| Definitions and supported reports | `GET /api/v1/reporting/definitions?status=ACTIVE&pageSize=100` returned the seven active controlled definitions. Runtime requests executed all seven report codes and verified their response rows. |
| KPIs and date filters | `GET /api/v1/reporting/kpis?dateFrom=2026-01-01&dateTo=2026-01-01` returned the 16 controlled KPI values. In the authenticated browser, changing the date to 2026-01-02 changed date-bound measures to zero and cleared prior results. |
| Outlet isolation | The authenticated user switched between Reporting Outlet and Reporting Second Outlet. The visible scope and report values changed from 100/99 to 40/44, matching each outlet’s persisted order. |
| Report details | The shell Reports navigation opened the API-backed Sales Summary; the browser displayed the row values listed above. |
| Empty/error/loading states | The empty date result displayed zero date-bound metrics; an API 403 after capability revocation rendered the permission error. Loading/clearing behavior is wired to request and context transitions and covered by Angular state tests. |
| Restricted user | Direct `/reports` navigation resolved to `/forbidden`. An authenticated Reporting KPI request from a user assigned to the correct restaurant returned HTTP 403 `FORBIDDEN` (“You do not have permission to perform this action.”). |
| Forged tenant context | An authenticated request with a restaurant ID outside the account’s organization returned HTTP 403 `FORBIDDEN` (“The requested restaurant is outside the authenticated organization.”). Existing runtime tenant-isolation tests also reject cross-tenant context overrides. |
| Capability revocation | In the disposable database, the reporting role’s `reporting-reports:READ` and `reporting-definitions:READ` assignments were removed (2 rows). An outlet switch triggered the existing capability refresh; navigation showed no authorized features, API requests returned 403, and direct `/reports` navigation resolved to `/forbidden`. |
| Logout | The authenticated reporting user signed out from a populated Reports page and was redirected to `/login`; the report data was no longer rendered. |
| Exports/pagination/sorting | No export operation or generic report-result pagination/sort contract exists in the OpenAPI specification. No export was claimed or fabricated; export acceptance is not applicable to the current supported contract. |

## Test/build results

| Validation | Result |
|---|---|
| Focused Angular Reporting tests | 6 passed |
| Full Angular test suite | 155 passed |
| Focused Reporting PostgreSQL runtime suite after final regression addition | 7 passed |
| Full backend Jest suite on a fresh migrated database, with Reporting runtime enabled | 82 suites passed, 20 skipped; 265 tests passed, 157 skipped (422 total) |
| Backend TypeScript build | Passed |
| Backend test TypeScript check | Passed |
| Production Angular/PWA build | Passed |

The first run of the new status regression used a cancelled synthetic row whose date fell outside the business-date query and failed that assertion. The fixture was corrected to use explicitly dated cancelled/voided records; the focused runtime suite and final full backend suite then passed. No final test failures remain.

The production Angular build reported the existing initial-bundle budget warning (877.15 KB against a 500 KB budget) and existing style-budget warnings in Online Ordering, Inventory, Orders, and POS. The build completed successfully; budgets were not changed.

## Remaining limitations

- No export endpoint exists; CSV/XLSX export was not added or tested.
- No historical sales trend, menu-item/category report, customer segmentation, predictive insight, generic sorting, or generic paged report execution is in the current contract.
- Inventory reporting is current-state only. Customer counts are restaurant-wide even when customer-order measures are outlet-filtered.
- Payment count includes all payment states per the existing contract; captured amount follows payment lifecycle status, while refunds follow processed Refund ledger status and processing date.
- Backend Jest reported 157 skipped tests; these are reported as skipped, not passed.

## Disposable-resource cleanup

Stopped the compiled backend and production artifact servers. Dropped all Prompt 068 PostgreSQL databases created during focused, full-suite, and regression runs. A final `pg_database` query for `restaurant_prompt068_%` and `restaurant_payment_%` returned no rows. No disposable reporting database or local application server remains running.
