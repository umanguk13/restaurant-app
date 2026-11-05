# Domain Event Catalog

The catalog is defined in `server/src/modules/integration/domain/events.ts`. Payload and envelope validation runs at event creation and again at dispatch. Event names are stable identifiers; incompatible payload changes require a new event version rather than silently changing version 1.

| Event | Version | Aggregate | Producer | Payload |
| --- | --- | --- | --- | --- |
| `ORDER_PLACED` | 1 | Order | Orders | `orderId`, `orderNumber`, `status` (`PLACED`), nullable `outletId`, nullable `customerId` |
| `ORDER_STATUS_CHANGED` | 1 | Order | Orders | `orderId`, `orderNumber`, `previousStatus`, `status`, nullable `outletId` |

Both order events are emitted after the producing transaction resolves. The envelope contains a unique event ID, occurrence time, aggregate identity, tenant/request/correlation context, producer/schema metadata, and optional tags. Order event payloads intentionally contain lifecycle facts, not a complete order snapshot or payment data.

## Dispatch Behavior

Handlers are registered explicitly. Dispatch is sequential. A handler's successful delivery is deduplicated by `(handler name, event ID)` for the lifetime of the process. Handler failures are returned and logged independently, and later handlers still execute. This is process-local observability and idempotency only; it is not a durable delivery guarantee.
