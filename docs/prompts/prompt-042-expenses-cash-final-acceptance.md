# Prompt 042 Expenses, Cash Management and Petty Cash Acceptance

## Status

**PARTIAL**. The Prompt 042 foundation compiles and migration 020 has been applied to a dedicated PostgreSQL database. Full authenticated HTTP, concurrency, rollback, audit, OpenAPI parity, and database runtime acceptance remain to be executed.

## Environment

- PostgreSQL: 18.6
- Host/port: localhost:5432
- Database: restaurant_expenses_042
- Secrets: not recorded

## Migration

- Migration up: PASS
- Migration 020: PASS, applied
- Migration 021: PASS, applied; seeds the explicit `expenses.markPaid` capability.
- Migration down/up cycle: PASS
- Tables: expense_categories, expenses, petty_cash_accounts, petty_cash_transactions, cash_reconciliations, expense_attachments
- Live route smoke: PASS, expenses/categories/petty-cash return HTTP 401 without a token; readiness returns 200; Swagger UI returns 200 after redirect.

## Entities and APIs

Implemented categories, expenses, petty cash accounts and ledger transactions, reconciliations, attachment metadata, and summary analytics. Routes are registered under `/api/v1/expenses` and documented in OpenAPI.

## Core behavior

- Expense lifecycle: DRAFT, SUBMITTED, APPROVED, REJECTED, CANCELLED, PAID.
- Petty cash opening creates an OPENING_BALANCE ledger row.
- Cash-in/cash-out lock the account row and reject negative balances.
- Cash expense settlement and expense PAID transition share a transaction.
- Reconciliation records expected, actual, and variance without silently changing the ledger.
- Idempotency uses persisted workforce command storage.

## Acceptance gates

| Gate | Result |
|---|---|
| Backend build | PASS |
| Fresh PostgreSQL migration up | PASS |
| Migration down/up | NOT VERIFIED |
| Authenticated HTTP runtime | NOT VERIFIED; unauthenticated route protection smoke passed |
| Expense lifecycle | NOT VERIFIED |
| Petty cash ledger | NOT VERIFIED |
| Cash concurrency | NOT VERIFIED |
| Expense approval concurrency | NOT VERIFIED |
| Payment atomicity | NOT VERIFIED |
| Idempotency | NOT VERIFIED at runtime |
| Rollback | NOT VERIFIED |
| Authentication/authorization | NOT VERIFIED |
| Tenant/outlet isolation | NOT VERIFIED |
| Audit persistence | NOT VERIFIED |
| OpenAPI parity | NOT VERIFIED |
| Database integrity | NOT VERIFIED after runtime scenarios |
| Full regression | PASS, 59 suites passed, 11 skipped; 169 tests passed, 91 skipped |
| Client build | PASS, existing bundle-budget warnings |

## Prompt 042A Runtime Closure Update (2026-10-02)

### Authenticated runtime evidence

- Real persisted user/session/JWT fixture: PASS.
- Category creation: PASS, HTTP 201.
- Petty cash account creation: PASS, HTTP 201.
- Opening ledger: PASS, one row with 0.00 -> 1000.00.
- Cash-in/cash-out: PASS, balances 1000.00 -> 1500.00 -> 1300.00.
- Negative withdrawal: PASS, HTTP 409; no ledger row; balance remained 1300.00.
- Expense create/submit/approve/pay: PASS, HTTP 201/200/200/200.
- Petty cash expense ledger settlement: PASS, one EXPENSE ledger row and correct balance reduction.
- Payment idempotency: PASS, first payment 200 and exact replay 200.
- Added account detail/update/close support, explicit adjustment, reconciliation list/cancel, attachment list/delete, category detail, and category/outlet analytics routes.

### Runtime defect fixed

Petty cash account creation initialized `current_balance` to the opening amount and then posted an opening ledger transaction, double-counting the opening balance. The account now starts at zero and the opening ledger establishes the balance.

### Remaining Prompt 042A gates

| Gate | Result |
|---|---|
| Full authentication matrix | NOT VERIFIED |
| Capability-by-capability authorization | NOT VERIFIED |
| Tenant/outlet isolation | NOT VERIFIED |
| Category duplicate/parent/circular tests | NOT VERIFIED |
| Full expense command idempotency | PARTIAL; payment and creation verified, lifecycle commands remain unwrapped |
| Cash concurrency | NOT VERIFIED |
| Approval concurrency | NOT VERIFIED |
| Expense numbering concurrency | NOT VERIFIED |
| Petty-cash transaction concurrency | NOT VERIFIED |
| Rollback fault injection | NOT VERIFIED |
| Reconciliation adjustment/close account | NOT VERIFIED; close and adjustment routes are not implemented |
| Attachment list/delete | NOT VERIFIED; only metadata creation is implemented |
| Full analytics set | NOT VERIFIED; summary only is implemented |
| Audit persistence | NOT VERIFIED end-to-end |
| OpenAPI parity | NOT VERIFIED |
| Post-runtime database integrity | NOT VERIFIED |

## Remaining limitations

Full runtime acceptance must verify migration rollback/reapply, seeded authenticated users and permissions, expense and cash workflows, concurrent withdrawals, approval races, idempotent command replay/conflict, rollback fault injection, audit rows, OpenAPI parity, and post-runtime PostgreSQL integrity. Accounting/GL, tax, payroll, object storage, and multi-level approval remain out of scope.
