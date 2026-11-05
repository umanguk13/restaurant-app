# Reports & Analytics Workspace Audit

## Scope and method

This audit traces the Angular route and active component, the Reporting module routes and application service, the OpenAPI contract, migrations, runtime tests, navigation capabilities, and the previous Prompt 037C acceptance report. It does not treat the separate legacy `/reports/*` controller as the current Reporting contract.

## Initial implementation findings

| Feature | Initial classification | Evidence |
|---|---|---|
| `/reports` and `/analytics` presentation | `UI_ONLY_OR_MOCKED` | Both routes opened `AnalyticsComponent`; its injected service was instantiated with `new` and returned hard-coded revenue, orders, customers, menu, outlet and insight data. |
| Sales, order, payment and customer metric cards | `UI_ONLY_OR_MOCKED` | Summary values and comparison percentages came from constants; they did not call Reporting APIs. |
| Sales trend, order-type mix, menu/category performance, customer segments and payment-method mix | `UI_ONLY_OR_MOCKED` | The chart and breakdowns were fixed demo values. The backend has no trend, menu-item, category, customer-segment or payment-method-share contract. |
| Date and outlet filters | `UI_ONLY_OR_MOCKED` | The displayed controls modified local labels/synthetic values; outlet choices were fixture names, not authorized application context. |
| Report details and export | `MISSING` | No active Angular Reporting API client or export endpoint was present. |
| Legacy `ReportsComponent` | `CONTRACT_LIMITED` | It was not routed and called old `/reports/sales`, `/reports/payments` and `/reports/agents` endpoints with unrelated company/project/agent fields. Those are not the current restaurant Reporting contract. |
| Controlled report catalog and KPI API | `API_INTEGRATED` (backend only) | `server/src/modules/reporting/presentation/routes.ts` exposes authenticated `/api/v1/reporting/*`; the service contains seven controlled reports and sixteen KPIs. |
| Tabular pagination, sorting, drill-down and exports | `CONTRACT_LIMITED` | Execution accepts date/scope/business filters but not page/sort; execution returns rows in one response with a fixed pagination descriptor. Execution history detail returns execution metadata, not a paged result endpoint. No export operation is contracted. |
| Restaurant-local date and outlet timezone handling | `API_INTEGRATED` (backend) | The Reporting service uses active outlet/restaurant timezone settings, then Restaurant timezone and UTC, with inclusive local dates converted to a half-open PostgreSQL interval. |
| Restaurant/outlet/capability enforcement | `API_INTEGRATED` (backend), `MISSING` (active route UI) | Reporting endpoints enforce `reporting-reports`, `reporting-definitions` and `reporting-metrics` capabilities and authenticated restaurant scope; active Angular routes initially had no capability guard and Analytics navigation used a different capability from the KPI endpoint. |

## Verified current Reporting contract

The current route registration is under `server/src/modules/reporting/presentation/routes.ts`, included by `server/src/routes/index.ts`. The OpenAPI contract is assembled by `server/src/infrastructure/openapi/reporting.openapi.ts`; migration `014-create-reporting` creates definition, execution and metric catalog tables. Runtime coverage is in `server/tests/integration/reporting.postgres.runtime.test.ts` and `server/tests/integration/reporting.timezone.postgres.runtime.test.ts`.

| Controlled code | Authoritative source and exposed fields | Contract limits |
|---|---|---|
| `SALES_SUMMARY` | Completed Orders; subtotal, discounts, tax, grand total, completed count and average grand total. | No time-series bucket or order-line breakdown. |
| `ORDER_SUMMARY` | Orders; total/completed/cancelled counts and average completed-order total by order type. | Status counts are not a full status histogram; no separate voided-order measure. |
| `PAYMENT_SUMMARY` | Payments plus processed Refund records; payment count and captured, refunded and net collected amounts grouped by method. | Payment count includes all payment states; capture uses payment status and `total_amount`; refunds use processed refund amounts and `processed_at`. |
| `INVENTORY_SUMMARY` | Current stock balances; on-hand, reserved, available, average cost, value and low-stock flag. | Current balance, not historical inventory; accepted date bounds do not make this a historical report. |
| `PROCUREMENT_SUMMARY` | Purchase orders and items; ordered/received/outstanding counts and values. | No supplier or item detail page contract beyond supported filters and returned summary rows. |
| `CUSTOMER_SUMMARY` | Customer records and completed customer Orders; total/active/inactive/new customers, order count and sales. | Customer totals are restaurant-wide; outlet filtering applies to customer-order totals, not customer counts. |
| `LOYALTY_SUMMARY` | Loyalty accounts and transactions; account, earned/redeemed/adjusted points and current balance fields. | No cohort or customer segment report. |

The KPI endpoint exposes the existing 16 codes: `TOTAL_SALES`, `NET_SALES`, `TOTAL_ORDERS`, `COMPLETED_ORDERS`, `CANCELLED_ORDERS`, `AVERAGE_ORDER_VALUE`, `TOTAL_DISCOUNTS`, `TOTAL_TAX`, `CAPTURED_PAYMENTS`, `REFUNDED_PAYMENTS`, `ACTIVE_CUSTOMERS`, `NEW_CUSTOMERS`, `LOW_STOCK_ITEMS`, `OPEN_PURCHASE_ORDERS`, `POINTS_EARNED`, and `POINTS_REDEEMED`. The API requires inclusive `dateFrom` and `dateTo`; it optionally accepts outlet and report-specific order, payment-method, inventory-item and supplier filters. It does not expose menu-item performance, a historical sales series, customer segmentation, generic sorting/paging, CSV/XLSX export, or a time-zone selection parameter.

## Completion changes

- Replaced the active Analytics demo data with typed calls to `/reporting/definitions`, `/reporting/kpis` and controlled report execution.
- Added inclusive business-date inputs and uses the authorized tenant context's selected outlet. The displayed scope/date range is explicit. Context changes cancel in-flight work and clear loaded data; date edits cancel and clear prior results; logout clears report data.
- Added separate loading, empty, error and unauthorized states. Direct `/reports` and `/analytics` route access and navigation now require restaurant-scoped Reporting read and definition-read capabilities; report execution remains subject to the backend `EXECUTE` capability and an API denial is shown without loosening permissions.
- Removed unsupported demo claims (trends, menu performance, customer segments, method percentages and insights) from the active workspace. The UI renders only the KPI and controlled report fields returned by the contract.
- Corrected payment-report refund totals to sum only processed Refund ledger amounts by refund processing business date. Captured payment totals remain separate and net collected is captured less processed refunds; pending/failed/cancelled refund records are excluded.

## Classification after completion

| Feature | Current classification | Notes |
|---|---|---|
| KPI cards, controlled report catalog and report result rows | `API_INTEGRATED` | Real API responses, with no client-side business calculation or fallback data. |
| Inclusive date range and authorized selected outlet | `API_INTEGRATED` | Uses the backend's restaurant/outlet timezone logic and tenant context headers; the selected outlet is also an explicit supported filter. |
| Scoped route/navigation capability and authorization errors | `API_INTEGRATED` | Route gates use existing capabilities; API remains authoritative for report execution, and the UI handles 403 responses. |
| Sales trend chart, menu/item/category performance, customer segments, predictive/operational insight cards | `MISSING` | No corresponding report response/contract exists; no synthetic value is shown. |
| Pagination, user-selected sorting and export | `CONTRACT_LIMITED` | No matching operation/parameters in the current OpenAPI contract; none is fabricated in the UI. |
| Legacy `/reports/*` UI/controller | `CONTRACT_LIMITED` | Retained but not routed or used by the active workspace; unrelated legacy fields should not be confused with Reporting module results. |

## Runtime evidence available

Prompt 037C previously recorded successful PostgreSQL timezone, tenant, capability, source immutability, seven-report, 16-KPI and OpenAPI verification; see `docs/prompts/prompt-037c-reporting-final-acceptance.md`. In this completion run, focused runtime tests and the full backend suite were run against newly created disposable databases with `REPORTING_RUNTIME=1`; exact current run counts and evidence are recorded in `docs/implementation-reports/PROMPT-068-REPORTS-ANALYTICS-WORKSPACE-FINAL.md`.

## Remaining contract limitations

This workspace intentionally does not present time-series charts, product/menu ranking, customer segments, forecast/insight claims, or export buttons. The current backend contract also does not provide generic execution pagination or sortable columns. Adding those requires a separately scoped contract/backend change and acceptance criteria; this audit does not define new metric semantics.
