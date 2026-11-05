# Reporting Architecture

## Scope

Reporting provides controlled operational reports, synchronous execution history, KPI definitions, and tenant-scoped result structures. It does not execute client SQL, schedule jobs, forecast, cache, export files, or maintain a shadow warehouse.

## Entities

- `ReportDefinition` stores a server-controlled report catalog entry and parameter/output metadata.
- `ReportExecution` records PENDING/RUNNING/COMPLETED/FAILED execution state, parameters, scope, row count, and error code.
- `AnalyticsMetric` stores controlled KPI definitions and units.

## Catalog

The initial catalog contains `SALES_SUMMARY`, `ORDER_SUMMARY`, `PAYMENT_SUMMARY`, `INVENTORY_SUMMARY`, `PROCUREMENT_SUMMARY`, `CUSTOMER_SUMMARY`, and `LOYALTY_SUMMARY`.

Completed Orders are the finalized sales source: DRAFT and CANCELLED orders do not contribute to finalized sales. Payment reports use Payments as source of truth; inventory, procurement, customers, and Loyalty use their existing tables and ledgers.

The controlled KPI endpoint returns `TOTAL_SALES`, `NET_SALES`, `TOTAL_ORDERS`, `COMPLETED_ORDERS`, `CANCELLED_ORDERS`, `AVERAGE_ORDER_VALUE`, `TOTAL_DISCOUNTS`, `TOTAL_TAX`, `CAPTURED_PAYMENTS`, `REFUNDED_PAYMENTS`, `ACTIVE_CUSTOMERS`, `NEW_CUSTOMERS`, `LOW_STOCK_ITEMS`, `OPEN_PURCHASE_ORDERS`, `POINTS_EARNED`, and `POINTS_REDEEMED`.

## Date and Time

`dateFrom` and `dateTo` are inclusive business-calendar dates. Reporting resolves the timezone from the existing `restaurant_settings.timezone`; for an outlet-filtered request, it first uses the active `outlet_settings.timezone` for an outlet belonging to the authenticated restaurant. If no active outlet setting exists, it falls back to the restaurant setting, then the existing `restaurants.timezone`, then `UTC`. A client-supplied outlet from another restaurant cannot select that outlet's timezone.

PostgreSQL converts each local midnight with `timestamp AT TIME ZONE <resolved IANA zone>`. The lower bound is midnight at the start of `dateFrom`; the exclusive upper bound is midnight after `dateTo`, also resolved in the same zone. This half-open interval handles daylight-saving day lengths and avoids end-of-day precision errors. Source timestamps are not changed; their UTC instants are compared to the generated `timestamptz` boundaries. The date predicates for Orders, Payments, Customers, Loyalty, and Procurement use this rule. Inventory is a current-balance report and has no date filter.

For example, on `2026-01-01` in `Asia/Kolkata`, the business-day interval is `[2025-12-31T18:30:00Z, 2026-01-01T18:30:00Z)`. An event at `18:29:59.999Z` belongs to the previous local day; an event at `18:30:00Z` and one just after belong to January 1. The query relies on PostgreSQL's IANA timezone database for conversion. Prompt 037C verified these boundaries with persisted source rows and Reporting HTTP requests against PostgreSQL 18.6.

## Scope and Authorization

Reporting is protected by the existing authentication, authorization, tenant-context, and audit infrastructure. Definitions, executions, and metrics are restaurant-owned; optional outlet filters are constrained by the authenticated restaurant. Client-supplied organization, workspace, restaurant, or outlet fields are not used to replace authenticated context.

## Security

Report definitions accept catalog codes only. SQL, query text, and executable query definitions are rejected. Report execution is read-only against source domains and creates an auditable execution record. Failed executions are retained as FAILED with an error code and no partial result metadata.

## Performance

Tenant, restaurant, status, and execution-time indexes are created by migration. Tabular responses are paginated with a maximum page size of 100. Future phases may add materialized views, caching, scheduled workers, and exports without changing the report contract.
