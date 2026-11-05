# Kitchen / KOT Architecture

The backend kitchen module lives under `server/src/modules/kitchen/` and implements the kitchen-side operational slice for KOT generation, kitchen station management, item-level progress tracking, and kitchen queue queries.

## Verified entities

- Kitchen
- KitchenStation
- KOT
- KOTItem
- KOTStatusHistory
- KOTItemStatusHistory
- KOTNumberCounter
- KOTIdempotencyKey

## Ownership model

- Kitchen belongs to an outlet.
- KitchenStation belongs to a kitchen and the same outlet as that kitchen.
- KOT belongs to a restaurant, outlet, and kitchen.
- KOTItem belongs to a KOT, an order item, and a kitchen station.
- KOTStatusHistory belongs to a KOT.
- KOTItemStatusHistory belongs to a KOT item.

## Verified rules

- Kitchen codes are unique within an outlet.
- Kitchen names are required.
- Kitchen status is constrained to `ACTIVE` and `INACTIVE`.
- Only one default kitchen per outlet is supported by the current implementation.
- Kitchen station codes are unique within a kitchen.
- Station display order cannot be negative.
- Station status is constrained to `ACTIVE` and `INACTIVE`.
- KOT numbering is counter-based and does not rely on `MAX(kotNumber) + 1`.
- KOT priority is constrained to `NORMAL`, `HIGH`, and `URGENT`.
- KOT item and KOT status transitions are validated in the application layer.

## Lifecycle

The verified KOT lifecycle is:

- `DRAFT -> QUEUED -> IN_PROGRESS -> READY -> COMPLETED`
- `CANCELLED` and `VOIDED` are controlled terminal states.

The verified KOT item lifecycle is:

- `QUEUED -> IN_PROGRESS -> READY -> COMPLETED`
- `CANCELLED` and `VOIDED` are controlled terminal states.

## Aggregate status rule

- An empty KOT derives `DRAFT`.
- If every active item is `QUEUED`, the KOT derives `QUEUED`.
- If any active item is `IN_PROGRESS`, the KOT derives `IN_PROGRESS`.
- If all active items are `READY` or `COMPLETED`, the KOT derives `READY` unless all active items are `COMPLETED`.
- Cancelled and voided items are excluded from active aggregation.

## Snapshot strategy

- KOT items store item name, quantity, modifier snapshot data, special instructions, station id, and order-item reference at creation time.
- Historical KOT display is not dependent on current catalog data.
- The implementation uses snapshots rather than live catalog joins for kitchen-facing work items.

## Station assignment

- New KOT items must reference a station belonging to the same kitchen and outlet as the KOT.
- Inactive stations are rejected for new assignment.
- Cross-kitchen and cross-outlet station assignment is rejected.

## Numbering

- Numbering uses a dedicated counter table keyed by outlet, reset frequency, and period key.
- Supported reset frequencies are `NEVER`, `DAILY`, `MONTHLY`, and `YEARLY`.
- PostgreSQL runtime acceptance exercised KOT creation and command updates. Command mutations lock the target KOT row; item transitions lock the parent KOT before updating the item and deriving aggregate status.
- Concurrent-request race behavior and transaction rollback under induced failures were not stress-tested.

## Authorization

The kitchen module uses the existing capability-based authorization system with these capability families:

- `kitchen.*`
- `kitchen-stations.*`
- `kot.*`
- `kot-items.*`

Authorization scopes are resolved from the actual kitchen, KOT, or KOT item being accessed, rather than from role names.

## Audit

Verified audit coverage includes:

- `KITCHEN_CREATED`
- `KITCHEN_UPDATED`
- `KITCHEN_STATION_CREATED`
- `KITCHEN_STATION_UPDATED`
- `KOT_CREATED`
- `KOT_QUEUED`
- `KOT_STARTED`
- `KOT_READY`
- `KOT_COMPLETED`
- `KOT_CANCELLED`
- `KOT_VOIDED`
- `KOT_REPRINTED`
- `KOT_UPDATED`
- `KOT_ITEM_STATUS_CHANGED`

Audit records preserve actor, tenant context, request id, resource type, resource id, and before/after state where applicable.

## Idempotency

- KOT creation reuses the existing idempotency pattern scoped to the outlet and key value.
- Same-key/same-payload retries resolve to the existing KOT when the stored request hash matches.
- Same-key/conflicting-payload requests are rejected.
- KOT transition, reprint, and void reuse the same `Idempotency-Key` contract.
- Command request hashes include the command name, KOT id, and payload so different command bodies cannot collide.
- Same-key/same-payload command retries replay the existing KOT without creating extra history or audit events.
- Same-key/conflicting-payload command retries are rejected.

## POS and Kitchen UI integration

- Orders exposes explicit KOT creation for eligible orders. It loads active kitchens and stations from the existing APIs and requires every order item to be assigned to an active station before submission.
- Kitchen queue reads and item transitions use the outlet-scoped KOT APIs. The KDS paginates outlet tickets, shows known and unknown backend status values safely, offers supported item progression and confirmed item cancellation/void plus whole-KOT cancellation, and only displays authoritative server responses.
- Station filtering is sent to the outlet-scoped KOT list API and is applied by the repository through the KOT-item association. The selected station view renders only matching items.
- Whole-KOT void is available only with the existing `kot.VOID` capability and requires a reason. The KDS does not optimistically update statuses or retry rejected transitions.
- KOT creation and item progress persist through the existing backend use cases, including idempotency, history, and audit records.
- Kitchen listing is restaurant-scoped (`kitchen.read.restaurant`); the runtime fixture grants that read capability through a separate restaurant-scoped role assignment, without widening outlet-scoped order/KOT permissions.
- The existing KOT event types have no registered event producer. The KDS supports manual refresh, refresh after mutations, and refresh after realtime reconnect; realtime KOT delivery is not claimed.

## Database migration

- The Kitchen schema migration is registered as migration 028 and is applied by the standard migration runner.
- A clean PostgreSQL migration and KOT runtime acceptance verified the schema, KOT creation, idempotent replay, item transitions, history, audit, and outlet isolation.

## API surface

The verified kitchen routes are:

- `GET /api/v1/kitchens`
- `GET /api/v1/kitchens/{id}`
- `POST /api/v1/kitchens`
- `PATCH /api/v1/kitchens/{id}`
- `GET /api/v1/kitchens/{kitchenId}/stations`
- `POST /api/v1/kitchens/{kitchenId}/stations`
- `GET /api/v1/kitchen-stations/{id}`
- `PATCH /api/v1/kitchen-stations/{id}`
- `GET /api/v1/kots`
- `GET /api/v1/kots/{id}`
- `POST /api/v1/kots`
- `PATCH /api/v1/kots/{id}`
- `POST /api/v1/kots/{id}/transition`
- `POST /api/v1/kots/{id}/reprint`
- `POST /api/v1/kots/{id}/void`
- These command routes accept `Idempotency-Key` for retry-safe mutation replay.
- `GET /api/v1/kots/{id}/status-history`
- `GET /api/v1/kots/{kotId}/items`
- `GET /api/v1/kot-items/{id}`
- `POST /api/v1/kot-items/{id}/transition`
- `GET /api/v1/kot-items/{id}/status-history`

## Known limitations

- Controlled rollback injection, printer integration, RabbitMQ, Redis, and KOT event publishing are outside the KDS operations contract.
- Whole-KOT cancellation uses the existing outlet-scoped KOT transition capability; item cancellation remains an independent per-item operation.
- Additional implementation and runtime evidence is documented in [kitchen-kds-operations.md](./kitchen-kds-operations.md).
