# Restaurant Feedback and Customer Experience

Prompt 043 introduces restaurant-scoped feedback without duplicating Customer, Order, User, Restaurant, or Outlet entities. Migration 022 stores feedback, categories, ratings, responses, follow-ups, status history, attachment metadata, flags, flag assignments, and a restaurant-scoped feedback number counter.

## Lifecycle and security

Management feedback commands follow explicit transitions: DRAFT to SUBMITTED; SUBMITTED to IN_REVIEW or REJECTED; IN_REVIEW to ASSIGNED or RESPONDED; ASSIGNED to RESPONDED; RESPONDED to RESOLVED; RESOLVED to CLOSED. Each successful command writes a status history entry in the same transaction. Responses are append-only. The response list endpoint currently returns customer responses only.

Feedback and order/customer lookups are constrained by authenticated restaurant context. Orders must be completed and owned by the restaurant; customer references must belong to that restaurant; outlet scope is checked against authenticated outlet context. Mutating commands use persisted workforce idempotency keys and audit records.

## Limits

The current implementation is a management API foundation. Public/customer token-based submission, notification delivery, full moderation workflows, complete analytic metric suite, full follow-up assignment/update operations, and a complete export/filter contract remain future work. No sentiment analysis is generated.
