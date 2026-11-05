# Prompt 066 - Customer CRM Workspace Integration

## 1. Final status

**COMPLETE WITH A NAVIGATION LIMITATION**

The active `/customers` workspace now uses the restaurant-scoped Customer APIs for customer records, saved addresses, and order history. Demo-derived CRM and loyalty metrics are no longer presented as customer data. The Customer API contract and the remaining navigation boundary are documented in `docs/architecture/customer-crm-workspace-contract.md`.

## 2. Contract audit and implementation

- Added typed API methods and response models for paginated customer search/listing, customer detail and mutations, address CRUD, and paginated order history.
- Added customer create/edit/deactivation and profile views; customer numbers and tenant ownership remain server-generated.
- Added saved-address create/edit/remove flows and display of the actual API-backed address details.
- Loaded customer authorization against the selected restaurant, even when an outlet is selected. Restaurant and outlet context changes clear existing workspace state and ignore stale responses.
- Kept address and order-history authorization independent from customer permissions. A 403 clears the affected data and refreshes capabilities for the restaurant scope.
- Improved server-side search so whitespace-separated name terms can match across first and last name fields; added PostgreSQL runtime coverage.
- Added stable ID tie-breakers to customer, address, and order ordering.
- Updated Customer OpenAPI query and field documentation.
- Replaced the demo-backed `/loyalty` route with a placeholder because the current API has no supported customer-linked loyalty lookup or communication-preference read contract.

## 3. User-facing behavior

- Customer lists use the restaurant API with search, status filters, and server pagination.
- Customer profiles show only supported API data; fabricated CRM metrics, loyalty balances, segments, and engagement activity are omitted.
- Customer create, edit, and deactivation use the corresponding API operations. Deactivation changes status to `INACTIVE`; it does not physically delete the record.
- Addresses can be created, edited, and physically removed through the address API.
- Order history is loaded separately and shows a genuine empty state when there are no matching orders.
- Customer lists remain restaurant-scoped rather than being filtered by the selected outlet.

## 4. Authorization and tenant boundaries

- Customer reads and mutations use the `customers` capability family at `RESTAURANT` scope.
- Address operations use the separate `customer-addresses` capability family.
- Order history requires `customer-orders.READ` and does not depend on `customers.READ`.
- The UI does not send restaurant or outlet IDs as Customer-list filters. Tenant headers continue to come from the existing context interceptor, and the server derives ownership from the authorized restaurant.
- Logout and scope changes clear customer, address, and order data.

## 5. PostgreSQL runtime acceptance

The Customer HTTP runtime suite was run against a freshly migrated, disposable PostgreSQL database:

- Customer runtime tests: **9/9 passed**.
- Coverage includes tenant isolation, create and server-generated numbers, full first/last-name search, address CRUD, deactivation, independent order-history authorization, and audit/transaction behavior.
- The temporary search-test database was dropped after the run and verified absent.

## 6. Production-artifact browser acceptance

The production PWA artifact and compiled API were exercised locally against the disposable Customer fixture:

1. Loaded the customer list from the API and searched for a customer by first-name term.
2. Created a customer and verified its assigned customer number and profile.
3. Edited the customer and verified the updated notes on the profile.
4. Added an address, edited its address line, and removed it; each change appeared in the refreshed profile.
5. Verified the empty order-history state.
6. Deactivated the test customer and verified `INACTIVE` in the list.
7. Deselected and reselected the outlet; customer data remained tied to the restaurant.

The full-name search enhancement was added after the browser session and is covered by the fresh PostgreSQL runtime test. Realtime was disabled for acceptance, so the browser logged disabled-WebSocket 503 responses; normal Customer API operations completed.

## 7. Tests and builds

- Focused Angular Customer/capability tests: **13 passed**.
- Full Angular suite: **131 passed**.
- Full backend Jest suite: **244 passed**, with opt-in PostgreSQL runtime tests skipped in that run.
- Customer PostgreSQL runtime suite: **9 passed**, 0 skipped.
- Backend TypeScript build: **PASS**.
- Production PWA build: **PASS**. Existing bundle and component-style budget warnings remain.
- `git diff --check`: **PASS**.

## 8. Cleanup and remaining limitation

The disposable Customer acceptance database was dropped and verified absent. The acceptance API and static-client servers were stopped, and ports 3000 and 4200 were verified closed.

When an outlet is selected and the operator has only restaurant-scoped Customer permissions, the shell navigation can still display “No features are authorized for this context.” The Customer route itself loads and enforces its restaurant-scoped permissions, but the shell currently evaluates navigation against its selected outlet capability set. Cross-scope navigation aggregation is an adjacent shell concern and remains a follow-up; the browser acceptance reached the Customer route directly.
