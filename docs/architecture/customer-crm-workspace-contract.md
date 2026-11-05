# Customer CRM Workspace Contract

## Scope and ownership

The `/customers` workspace uses the Customer APIs as its source of truth. Customer records belong to a restaurant, not an outlet. Selecting an outlet does not filter customer records or imply outlet ownership; the UI resolves permissions against the selected restaurant because the Customer routes require `RESTAURANT` scope. Restaurant and outlet changes clear the workspace data and reload authorization before making Customer requests.

The workspace does not use the seeded customer demo service. It does not calculate customer metrics, segments, preferred outlets, lifetime spend, loyalty balances, or engagement activity.

## Supported screens and operations

| UI capability | API contract | Authorization |
| --- | --- | --- |
| Searchable, status-filtered, paginated customer list | `GET /api/v1/customers` | `customers.READ` |
| Customer profile | `GET /api/v1/customers/:customerId` | `customers.READ` |
| Create customer | `POST /api/v1/customers` | `customers.CREATE` |
| Edit customer | `PATCH /api/v1/customers/:customerId` | `customers.UPDATE` |
| Deactivate customer | `DELETE /api/v1/customers/:customerId` | `customers.DELETE` |
| List, create, edit, and remove addresses | `/api/v1/customers/:customerId/addresses[/:addressId]` | `customer-addresses.READ/CREATE/UPDATE/DELETE` |
| Paginated order history | `GET /api/v1/customers/:customerId/orders` | `customer-orders.READ` |

Customer-list search is server-side and matches first name, last name, display name, customer number, phone, and email. Multi-word queries are split into terms, each of which must match at least one searchable field, so a full first-and-last name can match across both fields. Status and creation-date filters, page size, sort field, and sort direction are supported by the API. Customer and order result ordering uses an ID tie-breaker so equal sort values do not drift between pages.

Customer create/edit fields are limited to the API contract: first/last/display name, phone, email, date of birth, gender, status, and notes. Customer numbers and restaurant ownership are server-generated/resolved; callers do not submit tenant IDs. The list itself is not outlet-filtered.

Address list/read/write uses the address-specific capability family. Order history is loaded only when `customer-orders.READ` is present; it is a distinct permission from `customers.READ` and uses restaurant-scoped customer orders. Each history page contains up to 20 records and links to the existing order detail route.

## Boundaries and failure behavior

Customer deletion is deactivation (`INACTIVE`), not physical removal. Address removal is physical per the address API. API authorization and validation errors remain visible in the workspace; a forbidden response clears the affected data and refreshes the restaurant-scoped capability set. Customer records are not shown when Customer read permission is absent.

There is no supported customer-linked Loyalty account lookup in the current contract: the loyalty-account list route rejects its repository's `customerId` filter, and there is no direct lookup route by customer. The CRM communication-preference route only supports writes, with no read contract; campaign and segment APIs are not a per-customer interaction feed. Those values and summary metrics are therefore omitted rather than inferred or copied from demo fixtures. The `/loyalty` route is a non-demo placeholder until that separate vertical is integrated.

On logout or tenant-context change, previously loaded customer, address, and order data is cleared before another scope is loaded.
