# Loyalty Architecture

## Ownership

Loyalty is restaurant-owned and attaches to the existing Customer identity. A LoyaltyAccount belongs to exactly one Customer, LoyaltyProgram, and Restaurant. Customer remains a business identity; User remains the authenticated application identity.

## Ledger

LoyaltyTransaction is append-only. Points are integer values with signed effects: EARN and ADJUSTMENT_CREDIT are positive; REDEEM and ADJUSTMENT_DEBIT are negative. Each row stores balanceBefore, points, and balanceAfter. Account updates and ledger inserts occur in one transaction with row locking.

## Programs And Accounts

Only one ACTIVE LoyaltyProgram is allowed per restaurant by PostgreSQL partial unique index. Account numbers use a restaurant-scoped PostgreSQL counter and are formatted as `LOY-000001`. Duplicate Customer/program membership is prevented by a database unique constraint.

## Points Rules

The foundation uses a deterministic integer rule. Order earning is designed to use eligible subtotal after discount and before tax, multiplied by pointsPerCurrencyUnit and truncated to whole points. Manual earn/redeem/adjust operations are available through the protected Loyalty API. Rewards are a catalog foundation only; fulfillment is not implemented.

## Customer And Orders

Loyalty validates Customer restaurant ownership and does not create a second customer identity. Existing Orders remain the source of truth for financial values. The current foundation exposes an order-earning use-case boundary but full persisted Order runtime integration and reversal remain deferred. Loyalty does not automatically create accounts or change Online Ordering customer identity behavior.

## Authorization And Audit

Loyalty programs, accounts, transactions, and rewards use existing restaurant-scoped authorization capabilities. Mutations create centralized audit records with actor, scope, transaction type, points, and resulting balance. No passwords, tokens, or secrets are stored.

## Concurrency And Transactions

Account creation and account-number allocation are transactional. Point mutations lock the account row, validate balance/program rules, write an immutable transaction, update the account, and audit within one transaction. Order earning has a PostgreSQL unique reference index to prevent duplicate EARN rows for the same account/order.

## Expiration Boundary

EARN rows can store expiresAt, but no scheduler or automatic expiration worker is implemented. Future expiration processing must create EXPIRATION ledger rows rather than mutate historical EARN transactions.

## Explicit Non-Goals

Loyalty merge, campaigns, coupons, segmentation, AI scoring, communications, external providers, reward fulfillment, frontend, and background scheduling are outside this foundation.
