# Realtime WebSocket Protocol

## Endpoint and Authentication

Connect to `wss://<api-host>/api/v1/realtime?restaurantId=<uuid>` and optionally include `outletId`, `clientVersion`, and `correlationId`. The browser client offers two WebSocket subprotocols: `restaurant-realtime.v1` and `bearer.<existing-short-lived-access-token>`. The gateway selects only `restaurant-realtime.v1`; it never returns the bearer token as the negotiated protocol.

The server verifies the existing access JWT, active database session, active user, organization relationship, and selected restaurant/outlet hierarchy. `restaurantId` and `outletId` are requested scopes, not trusted claims. The tenant IDs are looked up in PostgreSQL and checked against the signed organization and parent relationships. Tenant headers never establish context; if supplied, they must match the resolved context or the upgrade is rejected. Use TLS (`wss`) outside local development.

When the handshake includes an `Origin` header, it must exactly match one of the configured `CORS_ORIGIN` values. Non-browser clients without an Origin remain subject to the same token/session and scope checks.

Connections must authenticate again after reconnect. Subscriptions are not restored by the server; the Angular service resubscribes its active channels after a successful new handshake.

## Client Commands

Messages are UTF-8 JSON objects, version 1, and are limited by `REALTIME_MAX_MESSAGE_BYTES`.

```json
{"type":"subscribe","version":1,"requestId":"sub-1","channel":"operations.orders"}
{"type":"unsubscribe","version":1,"requestId":"unsub-1","channel":"operations.orders"}
{"type":"ping","version":1,"requestId":"ping-1"}
```

The server acknowledges subscription with `subscribed`, including `alreadySubscribed` for an idempotent duplicate. Unsubscribe returns `unsubscribed` only for a channel owned by that connection. Ping returns `pong`. Unsupported versions, malformed JSON, unsupported commands, invalid channels, denied capabilities, rate limits, and message limits produce a normalized `error` envelope; no stack traces are sent.

```json
{"type":"error","version":1,"requestId":"sub-1","code":"FORBIDDEN","message":"Subscription is not authorized."}
```

## Channels and Capabilities

Base channels are controlled by the registry; clients cannot subscribe to arbitrary strings. Outlet channels use the form `operations.<domain>.outlet.<outlet-uuid>` and are independently authorized against the selected restaurant.

| Channel | Capability checked at selected scope |
| --- | --- |
| `operations.orders` | `orders.READ` |
| `operations.kitchen` | `kot.READ` |
| `operations.payments` | `payments.READ` |
| `operations.notifications` | `notifications.READ` |
| `operations.inventory` | `inventory-stock.READ` |
| `operations.procurement` | `procurement-purchase-orders.READ` |
| `operations.customers` | `customers.READ` |
| `operations.loyalty` | `loyalty-accounts.READ` |
| `operations.feedback` | `feedback.READ` |
| `operations.crm` | `crm-analytics.READ` |
| `operations.workforce` | `workforce-staff.READ` |
| `operations.stored-value` | `stored-value-wallets.READ` |

Capabilities are evaluated by the existing authorization service at restaurant or outlet scope. Organization/workspace/restaurant/outlet relationships are resolved server-side. A connection selected to an outlet is filtered to that outlet, even when it subscribes to a base channel. A restaurant-scoped subscription requires restaurant-level access and may receive authorized outlet events in that restaurant.

## Server Events

```json
{"type":"event","version":1,"eventId":"<stable-domain-event-id>","eventType":"ORDER_STATUS_CHANGED","occurredAt":"<iso-date-time>","correlationId":"<id>","restaurantId":"<uuid>","outletId":"<uuid-or-null>","payload":{"orderId":"<uuid>","orderNumber":"ORD-1","previousStatus":"PLACED","status":"CONFIRMED","outletId":"<uuid>"}}
```

Payloads are selected by per-event allowlists. Password hashes, tokens, credentials, raw gift-card codes, complete customer records, and unknown event payload fields are not forwarded. `eventId` is preserved from Prompt 046; clients can use it to identify repeats.

The current Prompt 046 event catalog emits `ORDER_PLACED` and `ORDER_STATUS_CHANGED`, both mapped to `operations.orders`. The registry also reserves mappings for KOT, payment, notification, inventory, procurement, customer, loyalty, feedback, CRM, workforce, and stored-value event names. Those mappings do not cause synthetic events to be published; each domain must first define and emit its own versioned Prompt 046 event. `NOTIFICATION_CREATED` is recipient-filtered by `userId` before delivery.

## Heartbeat, Limits, and Delivery

The server sends WebSocket ping control frames at `REALTIME_HEARTBEAT_INTERVAL_MS`, expects protocol pong frames, rechecks active user/session state, and closes stale or expired connections. Defaults and limits are configured with `REALTIME_*` environment settings. Current limits include per-process connections, subscriptions per connection, incoming frame size, and subscribe-request rate.

Prompt 046 dispatches sequentially in one process; WebSocket sends on each connection follow that order where practical. There is no ordering guarantee across processes, servers, or channels. Delivery is not exactly once. Event IDs remain stable, and network duplicates must be tolerated. A socket delivery failure is logged and isolated from the domain commit and other sockets.

WebSocket events are notification/update signals only. REST APIs and PostgreSQL remain authoritative, especially for payments, refunds, wallet balances, and gift cards. Reconnect requires a new handshake and client resubscription; no business commands are queued offline.
