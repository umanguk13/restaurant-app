# Online Ordering Architecture

## Public Flow

```text
QR token
  -> Ordering Session
  -> Public Menu
  -> Catalog
  -> Order Request
  -> Existing Orders
  -> Kitchen / Payments / downstream domains
```

Online ordering and QR ordering are entry channels. They do not persist a second order model.

## Public Menu Contract

The session-scoped endpoint is:

`GET /api/v1/public/ordering-sessions/:sessionToken/menu`

The endpoint accepts only the session token. Restaurant and outlet scope are resolved from the active ordering session; client query, body, or URL values cannot override that scope.

The response is a public read DTO containing:

- the active/default Catalog menu
- active menu categories
- active, available menu items
- the current outlet price, falling back to the global price when appropriate
- current availability
- active modifier groups attached to each item
- active modifiers in those groups

Inactive menus, categories, items, prices, modifiers, expired windows, unavailable items, and out-of-context relationships are excluded. Public order creation still revalidates the submitted item, price, availability, modifier, discount, tax, and total data through the existing Orders use case.

## Session Security

Public session context, public menu, and public order creation all require an active ordering session. A session whose `expiresAt` has passed is transitioned to `EXPIRED` and rejected. Closed and explicitly expired sessions are rejected. QR table tokens are validated against the selected channel restaurant/outlet and inactive QR tables are rejected.

QR orders map to the existing Orders fields as follows:

- `source`: `QR`
- `orderType`: `QR_ORDER`
- `tableId`: session table
- `orderingSessionId`: active ordering session
- restaurant and outlet: session scope

Online website orders use:

- `source`: `ONLINE`
- `orderType`: `ONLINE`
- `orderingSessionId`: active ordering session

## Idempotency

Public order requests pass the `Idempotency-Key` header to the existing Orders use case. The existing restaurant/outlet idempotency scope and request-hash conflict behavior remain authoritative. Session validation happens before order idempotency lookup can be used by a public request, so an expired session cannot replay an order.

## Transactions And Audit

Order persistence, line items, modifiers, totals, history, idempotency linking, and order audit are handled by the existing Orders transaction. Public ordering does not introduce a second transaction manager. Audit sanitization removes generic secrets as well as explicit `sessionToken` and `qrToken` properties.

Administrative online-ordering mutations continue to use the existing authorization and audit architecture. Restaurant Administration remains the owner of ordering settings and their audit events.

## PostgreSQL Verification

Prompt 034B runtime verification remains environment-dependent. Static migration review confirms the online-ordering migration defines UUID keys, foreign keys, unique QR/session tokens, restaurant/outlet/channel/table/status indexes, and reversible `up`/`down` operations. Live migration, end-to-end QR ordering, idempotency, and rollback verification require a configured PostgreSQL database.

## Future Boundaries

Rate limiting and abuse controls remain future infrastructure concerns for public endpoints. Payment authorization and capture remain owned by the Payments domain and are not implemented by Online Ordering.
