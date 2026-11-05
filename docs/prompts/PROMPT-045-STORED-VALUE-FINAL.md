# Prompt 045 Stored Value Final Acceptance

## Status

**PARTIAL**. Migration 024 and additive order tender migrations 025/026 are installed; authenticated PostgreSQL workflows and concurrency probes found and fixed defects. The complete authorization, isolation, rollback, expiration, and concurrency matrix is not verified.

## Environment

- PostgreSQL 18.6
- Host/port: localhost:5432
- Database: `restaurant_stored_value_045`
- Currency in runtime fixture: USD

## Migration and schema

- Migrations 024/025/026 up: PASS.
- Fresh migration up/down/up: PASS, all registered migrations reapplied.
- Tables: `stored_value_counters`, `gift_cards`, `gift_card_transactions`, `customer_wallets`, `wallet_transactions`.
- NUMERIC balances and primary/foreign/unique/check constraints created.

## Verified runtime

- Authenticated gift-card issue: PASS, HTTP 201; one ISSUE ledger row with 0.00 -> initial amount.
- Gift-card exact replay: PASS; same card ID; replay omits raw code.
- Same key/different issuance payload: PASS, HTTP 409.
- Wallet create/read: PASS, HTTP 201/200.
- Wallet credit/debit: PASS, HTTP 201.
- Wallet order redemption: PASS, HTTP 200; exact replay HTTP 200.
- Gift-card order redemption: PASS, HTTP 200.
- Gift-card refund: PASS, HTTP 200.
- Concurrent wallet credits: PASS, ten requests accepted, exact sum preserved.
- Concurrent wallet debits: PASS, ten requests accepted for valid available funds; exact balance preserved.
- Direct PostgreSQL ledger check: balances matched observed mutation sequence; duplicate wallet transaction numbers = 0.

## Defects fixed

1. ISSUE ledger initially would have double-counted initial card value; card now starts at zero and ISSUE establishes balance.
2. Gift ISSUE audit initially supplied a non-UUID fallback resource ID; command now resolves nested ledger/wallet/card UUIDs.
3. Gift ISSUE idempotency initially hashed a newly generated code hash; the hash now uses only client payload, so exact replays resolve to the same card.
4. Existing order-payment tender enum/model now includes WALLET and GIFT_CARD through additive migrations 025/026.
5. Wallet creation now enforces restaurant currency; wallet redemption enforces order currency and remaining order balance.

## Security, audit, OpenAPI

- Real authenticated restaurant-scoped requests succeeded for tested mutations.
- Cross-tenant and full capability matrices: NOT VERIFIED.
- Audit was exercised; comprehensive event/denial payload review: NOT VERIFIED.
- OpenAPI paths registered for implemented endpoints; full parity validation: NOT VERIFIED.

## Concurrency and rollback

- Wallet credit/debit concurrency probes passed for ten requests each.
- Ten concurrent wallet creation, ten gift-card redemption, and concurrent refund cases: NOT VERIFIED.
- Deterministic transaction failure injection and rollback state verification: NOT VERIFIED.

## Regression and builds

- Stored-value cents/OpenAPI tests: PASS, 2 suites / 3 tests.
- Backend regression: PASS, 64 suites passed, 11 skipped, 0 failed; 176 tests passed, 91 skipped, 0 failed.
- Backend build: PASS.
- Client build: PASS; existing bundle budget warnings remain (initial bundle +279.02 kB; POS SCSS +66 bytes; online-ordering SCSS +225 bytes).
- TypeScript diagnostics: backend build passes.

## Remaining limitations

No real external payment/provider integrations or scheduler. Gift cards are active on issue. Full expiration-ledger processing, exhaustive security/isolation, every command replay matrix, all concurrency scenarios, rollback injection, and OpenAPI/runtime parity remain unverified. Existing Payments allocation semantics are preserved; stored value records tender via order payment rows and links its own immutable ledger.
