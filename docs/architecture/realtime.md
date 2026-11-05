# Realtime Operations Architecture

## 1. Architecture

The HTTP API and a no-server `ws` WebSocket gateway share the same Node HTTP server. The gateway subscribes to the Prompt 046 `InProcessEventPublisher`; domain modules do not know about WebSockets and do not call the gateway. There is no direct domain query or mutation in ordinary event delivery.

```text
Domain transaction -> commit -> Prompt 046 DomainEvent -> in-process dispatcher
  -> realtime adapter -> authorized/filtering gateway -> WebSocket clients
```

The gateway is an adapter/consumer of the integration layer. It never participates in a Sequelize transaction. The integration runtime is created once by application composition and shared with REST diagnostics and realtime delivery.

## 2. Connection Lifecycle and Authentication

The browser offers `restaurant-realtime.v1` plus the existing short-lived access token in a `bearer.<token>` WebSocket subprotocol. The server selects only the realtime protocol. No public unauthenticated endpoint or new login mechanism is introduced.

The gateway verifies the JWT with the existing token service and then checks the persisted session and active user. Each connection receives a server-generated UUID, trusted user/session/organization IDs, PostgreSQL-resolved workspace/restaurant/outlet context, role codes, authorized capability codes, correlation ID, token expiry, and local subscription/heartbeat state. Internal connection details are not returned to clients or diagnostics.

`restaurantId` and optional `outletId` in the handshake are scope requests only. The gateway resolves their hierarchy from PostgreSQL and verifies it against the signed organization. Tenant headers do not select context; if present, mismatches reject the upgrade. Each subscription is independently authorized through the existing authorization service. Heartbeat rechecks persisted session/user activity and closes revoked or inactive contexts.

## 3. Channels and Authorization

The controlled registry includes `operations.orders`, `operations.kitchen`, `operations.payments`, `operations.notifications`, `operations.inventory`, `operations.procurement`, `operations.customers`, `operations.loyalty`, `operations.feedback`, `operations.crm`, `operations.workforce`, and `operations.stored-value`. Outlet variants are accepted only in the registered `operations.<domain>.outlet.<uuid>` shape and only within the selected restaurant.

Channel capability mappings follow actual repository permission domains: Orders, KOT, Payments, Notifications, Inventory Stock, Purchase Orders, Customers, Loyalty Accounts, Feedback, CRM Analytics, Workforce Staff, and Stored-Value Wallets. Permission scope is restaurant or outlet according to the authorized requested scope. An outlet-selected connection receives only matching outlet events; a restaurant-level subscription can receive events for outlets within its authorized restaurant.

## 4. Event Mapping and Payload Safety

`server/src/modules/realtime/domain/channels/registry.ts` holds the channel catalog, event mappings, and per-event payload field allowlists. Current emitted integration events are `ORDER_PLACED` and `ORDER_STATUS_CHANGED`. Mappings for KOT lifecycle, payment, notification, inventory, procurement, customer, loyalty, feedback, CRM, workforce, and stored-value are registered for later producers but do not create or publish events that do not exist in Prompt 046.

`NOTIFICATION_CREATED` is mapped as a private event and is filtered by recipient user ID. Sensitive, nested, unknown, and non-allowlisted fields are not sent. Financial events remain notification signals; clients must reload authoritative values through REST.

## 5. Protocol and Client API

The v1 protocol supports only `subscribe`, `unsubscribe`, and `ping`. Server responses include deterministic acknowledgements, normalized errors, `pong`, and the versioned event envelope documented in [realtime-protocol.md](../api/realtime-protocol.md). Duplicate subscriptions do not create duplicate registrations. Unknown commands/channels, malformed messages, oversized frames, unauthorized scopes, and rate-limit violations are rejected without stack traces.

The Angular `RealtimeService` reuses `AuthService.getToken()`, exposes connection state and event/error streams, provides typed channel subscriptions, bounds exponential reconnect attempts, resubscribes after reconnection, and pauses while offline. It does not queue business commands or wire pages into WebSockets. The server remains the authorization boundary.

## 6. Heartbeat, Limits, and Observability

The gateway uses native WebSocket ping/pong control frames, checks the connection timeout, revalidates session/user state, and clears per-connection channel sets when sockets close. Runtime controls are configured with `REALTIME_HEARTBEAT_INTERVAL_MS`, `REALTIME_CONNECTION_TIMEOUT_MS`, `REALTIME_MAX_CONNECTIONS`, `REALTIME_MAX_SUBSCRIPTIONS_PER_CONNECTION`, `REALTIME_MAX_MESSAGE_BYTES`, and `REALTIME_MAX_SUBSCRIBE_REQUESTS_PER_MINUTE`.

Structured logs include event/connection/user/tenant/channel identifiers and correlation metadata, never event payloads or tokens. `GET /integration/health` adds aggregate realtime counters for active/total/rejected connections, active subscriptions, delivered/failed events, heartbeat timeouts, and unauthorized subscriptions. It reveals no connection or user list and remains protected by the existing diagnostics capability.

A client send failure increments a counter, terminates that socket, and does not fail Prompt 046 dispatch or other client deliveries. Shutdown sends close frames and force-terminates unresponsive sockets after a bounded grace interval.

## 7. Delivery and Scaling Boundaries

Events are delivered in Prompt 046 sequential publication order and WebSocket send order per connection where practical. There is no cross-process/global ordering guarantee and no exactly-once network guarantee. Existing event IDs are forwarded unchanged. Failed socket sends do not roll back a committed domain transaction.

The gateway is process-local. With multiple Node instances, an event published on one instance reaches only that instance's sockets. Horizontal fanout will require a durable outbox and a shared broker/adapter (for example Redis or RabbitMQ) before multi-instance deployment. Neither is added here. Module Federation and frontend micro-frontends remain future integration options, not runtime dependencies in this foundation.

## 8. PWA Behavior and Remaining Producers

When the browser is offline, the service reports `DISCONNECTED`, stops retries, and reconnects with bounded backoff when connectivity returns. REST/offline command behavior remains separate.

Prompt 046 currently emits order events only. KOT, payments, and private notifications have mapping/security coverage but no end-to-end event producer/runtime proof in this prompt because their respective Prompt 046 event definitions do not exist. Those are explicit follow-up integration gates, not synthetic events.
