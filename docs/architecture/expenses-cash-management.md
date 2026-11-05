# Expenses and Cash Management Foundation

Prompt 042 adds restaurant-scoped operational expense tracking and outlet petty cash. It is not a general ledger, accounting, tax, payroll, or payment gateway settlement system.

## Source of truth

Expenses are operational records and do not create duplicate Payment-domain records. Supplier references reuse Procurement suppliers through `supplier_id`. Petty cash is an append-only ledger: every opening balance and cash movement records `balance_before`, signed `amount`, and `balance_after`.

Cash mutations lock the account row in PostgreSQL before checking available balance. Negative balances are rejected. Cash expense payment and its ledger entry are performed in one transaction.

## Lifecycle

Expenses move through `DRAFT -> SUBMITTED -> APPROVED -> PAID`; submission may move to `REJECTED`, and drafts may be `CANCELLED`. Financial fields are only editable while draft. Petty cash accounts are outlet-owned and have `ACTIVE`, `SUSPENDED`, and `CLOSED` states.

## Security and idempotency

All command routes use the existing persisted `workforce_idempotency_keys` storage with canonical SHA-256 request hashes. Same-key identical requests replay; changed payloads conflict. Authorization is restaurant/outlet scoped and tenant context comes from authenticated requests.

## Limitations

The current foundation exposes category management, expense creation/lifecycle, petty cash opening/cash-in/cash-out, expense settlement, reconciliation creation/completion, attachment metadata, and summary analytics. Object storage, multi-level approvals, bank reconciliation, accounting/GL, tax filing, and full reporting-dimension expansion are intentionally deferred.
