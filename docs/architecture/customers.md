# Customers Architecture

The active customer-management UI contract, supported operations, and explicit integration boundaries are documented in [Customer CRM Workspace Contract](./customer-crm-workspace-contract.md).

## Ownership

A Customer is a business identity, not an authenticated User. Customers belong to an Organization, Workspace, and Restaurant. They are restaurant-owned rather than outlet-owned, so the same customer may interact with multiple outlets of one restaurant.

CustomerAddress belongs to exactly one Customer. Addresses may be deleted without deleting historical orders.

## Orders

Orders remain owned by the Orders module. `Order.customerId` is nullable so guest checkout and historical unlinked orders remain supported. Customer order history reuses the Orders repository and is restaurant-scoped. Online Ordering customer identity integration remains deferred; public online guests are not automatically converted into Customer records.

## Numbering

Customer numbers are generated server-side by a restaurant-scoped PostgreSQL counter and formatted as `CUS-000001`. The counter allocation and customer insert run in one transaction, preventing a counter advance without a customer record.

## Addresses

Multiple addresses are supported. A partial unique PostgreSQL index enforces at most one default address per customer. Default changes clear the previous default and set the new default within one transaction.

## Search And Duplicates

Customer search is restaurant-scoped and supports name, customer number, phone, email, status, and creation date filters. Phone and email are normalized by trim/lowercase email handling. Exact matches remain duplicate-detection signals; customers are never merged automatically.

Customer creation does not expose `Idempotency-Key`; standard master-data creation follows the existing CRUD convention. Customer number allocation remains transaction-safe and concurrency-safe.

## Authorization And Audit

Customer, address, and customer-order capabilities use the existing scoped authorization service. The authenticated restaurant context is authoritative; client tenant identifiers are not accepted as ownership controls. Customer and address mutations use centralized audit records. Read endpoints are not audited.

## Deactivation

Customer deletion is implemented as status `INACTIVE`. Customer history and order relationships remain intact. Address deletion is physical because addresses are not order history records.

## Future Loyalty Boundary

Loyalty points, tiers, rewards, wallets, segmentation, campaigns, and merge operations are intentionally outside this module and belong to future vertical slices.
