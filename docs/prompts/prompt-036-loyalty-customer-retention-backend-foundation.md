# Prompt 036 — Loyalty & Customer Retention Backend Foundation

## Status

PARTIAL

## Scope

Implemented the initial Loyalty backend foundation under `server/src/modules/loyalty/`:

- LoyaltyProgram
- LoyaltyAccount
- immutable LoyaltyTransaction ledger
- LoyaltyReward catalog foundation
- Customer ownership validation
- restaurant-scoped account numbering
- integer balance mutations
- earn/redeem/manual adjustment APIs
- PostgreSQL uniqueness and tenant constraints
- scoped authorization capabilities
- audit integration
- OpenAPI paths/schemas
- migration 013

No Loyalty, marketing, AI, communication, external-provider, frontend, or Online Ordering identity expansion was added.

## Data Model

Migration 013 creates:

- `loyalty_programs`
- `loyalty_accounts`
- `loyalty_transactions`
- `loyalty_rewards`
- `loyalty_account_counters`

A restaurant may have only one ACTIVE program. Account numbers are restaurant-scoped. Customer/program/account relationships are foreign-key and application validated.

## APIs

Implemented routes include:

- `GET/POST /api/v1/loyalty/programs`
- `PATCH /api/v1/loyalty/programs/:programId`
- `GET/POST /api/v1/loyalty/accounts`
- `GET/DELETE /api/v1/loyalty/accounts/:accountId`
- `GET /api/v1/loyalty/accounts/:accountId/transactions`
- `POST /api/v1/loyalty/accounts/:accountId/earn`
- `POST /api/v1/loyalty/accounts/:accountId/redeem`
- `POST /api/v1/loyalty/accounts/:accountId/adjust`
- `POST /api/v1/loyalty/orders/:orderId/earn`
- `GET/POST /api/v1/loyalty/rewards`

## Authorization

Added restaurant-scoped capabilities for:

- `loyalty-programs`
- `loyalty-accounts`
- `loyalty-transactions`
- `loyalty-rewards`

## Customer Integration

LoyaltyAccount creation requires an ACTIVE Customer in the same restaurant as the active LoyaltyProgram. Customer identity is never copied or recreated. Inactive customers cannot receive new memberships.

## Points Rules

Points are integers. Manual EARN uses explicit integer points. REDEEM enforces minimum/maximum program limits and sufficient balance. Account balances are updated with signed ledger effects. Order earning uses eligible subtotal after discount and before tax when invoked, but the full order-based HTTP integration is not yet closed.

## Ledger

Transactions are append-only and store:

- signed points effect
- balance before/after
- reference type/id
- description and metadata
- optional expiration timestamp

A PostgreSQL unique partial index prevents duplicate order EARN rows per account/order.

## Idempotency

Ordinary program/account/reward CRUD does not add Idempotency-Key. Order earning duplicate protection is database-backed through the unique ledger reference index and existing transaction handling.

## Transactions

- Account number allocation and account creation are transactional.
- Point mutations lock the account row, write the ledger, update the account, and audit atomically.
- Program/account/transaction/reward mutations use centralized audit records.

## PostgreSQL Runtime

Scratch PostgreSQL 18.6 verification passed on `localhost:55432` using database `restaurant_loyalty_036`:

- migration up/down/re-up/status passed
- five Loyalty tables created
- 20 Loyalty indexes/constraints inspected
- one program persisted
- 11 accounts persisted
- two immutable point transactions persisted
- minimum account balance remained zero
- duplicate account numbers: zero

## Concurrency

The runtime suite passed 10 concurrent account creations with 10 unique account numbers. Account row locks protect point mutations. Same-order earning uniqueness is schema-protected, but a dedicated concurrent order-earning runtime test remains pending.

## Tests

- Loyalty unit suite: 3 passed
- Loyalty runtime suite: 4 passed
- Full backend: 48 suites passed, 5 skipped
- Full tests: 146 passed, 27 skipped
- Existing skipped suites are runtime-gated PostgreSQL suites when the final non-runtime command ran without database variables.

## Builds

- Backend typecheck: passed
- Backend build: passed
- Client build: passed with existing bundle-budget warnings

## Remaining Limitations

- Full order-based earning/reversal integration against a real persisted Order is not yet complete.
- Dedicated rollback failure-injection tests for account creation, earn, redeem, and adjustment are not yet complete.
- Concurrent same-order earning and concurrent redemption runtime tests are not yet complete.
- Full Loyalty-specific invalid/expired/inactive-user and missing-capability HTTP matrix is not yet complete.
- Loyalty account close/reward update/delete/reversal HTTP surfaces remain incomplete.
- No expiration scheduler is implemented by design.

## Final Assessment

PARTIAL
