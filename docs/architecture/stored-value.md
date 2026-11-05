# Restaurant Stored Value

Prompt 045 adds restaurant-scoped gift cards and customer wallets with append-only transaction ledgers. It does not implement external payment providers or store card credentials.

## Gift cards

Gift cards are active when issued. The generated high-entropy code is hashed with SHA-256 for lookup; only its last four characters are persisted for display. The raw code is returned only in the initial issuance response and is excluded from persisted idempotency replay data and audit metadata. Issuance writes an ISSUE transaction in the same transaction as card creation.

Redemption locks the card row, checks status, expiry, restaurant, order currency, unpaid order amount, and balance, then writes a paid `order_payments` row plus the immutable gift ledger debit atomically. Gift-card tender uses the existing order payment table; the separate Payments-domain full-order allocation contract is not changed.

## Customer wallets

A wallet is unique per restaurant/customer. Integer cents (`bigint`) are used for application arithmetic and PostgreSQL `NUMERIC(18,2)` for stored balances. Credit, debit, adjustment, refund, and order redemption lock the wallet row and append a balance-before/after ledger row in the same transaction. Wallet redemption records the existing order-payment tender as `WALLET`.

## Security and idempotency

All mutations require the existing persisted workforce command key store. Same-key/same-payload replays; changed payloads conflict. Tenant and customer/order ownership is checked server-side. Audit metadata contains operation and resource IDs only, never gift-card codes.

## Limits

Gift cards are activated at issue; no separate activation endpoint is needed. No external provider, gateway settlement, scheduler, or automatic expiration worker exists. Expired cards/wallets are rejected at redemption/mutation; full expiration-ledger automation, all requested adjustment/refund variations, and exhaustive concurrency/failure-injection gates remain under verification. Existing Payments allocations remain unchanged.
