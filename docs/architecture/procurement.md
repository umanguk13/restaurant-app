# Procurement Backend Architecture

The procurement backend follows the same Clean Architecture pattern used by the other server modules, but it is intentionally independent from inventory stock posting.

## Scope

- Suppliers
- Purchase orders
- Goods receipts
- Procurement numbering
- Procurement idempotency keys
- Procurement audit events

## Module Boundaries

- `domain/` defines procurement entities, status enums, list filters, command inputs, repository interfaces, and request actor context.
- `application/` contains procurement use cases, decimal-safe money/quantity helpers, request hashing, transition rules, and receipt-to-purchase-order reconciliation.
- `infrastructure/` contains Sequelize models, repository implementations, and persistence-specific helpers.
- `presentation/` contains Joi validators, controllers, and route wiring.

## Behavioral Notes

- Supplier CRUD is restaurant-scoped.
- Purchase orders are owned by a restaurant and outlet, use idempotent command keys for mutating actions, and support draft/submitted/approved/rejected/cancelled/received transitions.
- Goods receipts are outlet-scoped, use idempotent command keys for mutating actions, and update purchase order received quantities when posted.
- Procurement numbering uses dedicated counters rather than reusing order or inventory counters.
- Audit writes are best-effort and use procurement-specific action names.

## Current Integration

- Procurement models are registered during database bootstrap.
- Procurement routes are mounted under the shared `/api/v1` router composition.
- Procurement OpenAPI paths and schemas are included in the shared OpenAPI document.
- Capability checks are enforced through the existing authorization middleware and procurement permission codes.

## Deferred Work

- Goods receipt posting does not automatically update inventory stock balances yet.
- Live PostgreSQL verification is not captured here and should be run separately when database settings are available.

## Verification Note

Prompt 032A verified the current procurement slice against the implemented backend contract and kept the inventory integration boundary intentionally deferred.