# Kitchen KDS Operations

## Contract and lifecycle

The KDS uses the existing Kitchen module and does not define domain states. The current backend KOT states are `DRAFT`, `QUEUED`, `IN_PROGRESS`, `READY`, `COMPLETED`, `CANCELLED`, and `VOIDED`. KOT item states are `QUEUED`, `IN_PROGRESS`, `READY`, `COMPLETED`, `CANCELLED`, and `VOIDED`.

Allowed whole-KOT transitions:

| Current state | Allowed next state |
| --- | --- |
| `DRAFT` | `QUEUED`, `CANCELLED` |
| `QUEUED` | `IN_PROGRESS`, `CANCELLED`, `VOIDED` |
| `IN_PROGRESS` | `READY`, `CANCELLED`, `VOIDED` |
| `READY` | `COMPLETED`, `CANCELLED` |
| `COMPLETED`, `CANCELLED`, `VOIDED` | None |

Allowed KOT-item transitions:

| Current state | Allowed next state |
| --- | --- |
| `QUEUED` | `IN_PROGRESS`, `CANCELLED`, `VOIDED` |
| `IN_PROGRESS` | `READY`, `CANCELLED`, `VOIDED` |
| `READY` | `COMPLETED`, `CANCELLED` |
| `COMPLETED`, `CANCELLED`, `VOIDED` | None |

The KDS performs kitchen work at item granularity. It offers the allowed forward transition for each known active item state, plus confirmed item cancel/void actions when the user has `kot-items.TRANSITION`. For whole-ticket cancellation, it exposes the existing KOT transition to `CANCELLED` only when the user has `kot.TRANSITION`; cancellation requires explicit confirmation. It does not calculate aggregate KOT state locally; after an action it reloads the KOT and displays the backend result. Unknown status strings are displayed in their own column and are not actionable.

The existing whole-KOT transition API is not used to advance KDS work because item operations drive the backend aggregate status. KOT voiding is a separate supported action; the UI requires a reason and `kot.VOID`.

## Authorization and scope

- Queue reads use `GET /api/v1/kots` and require `kot.READ` at `OUTLET` scope.
- Kitchen listing uses `GET /api/v1/kitchens` and `kitchen.READ` at `RESTAURANT` scope.
- Station listing uses `GET /api/v1/kitchens/{kitchenId}/stations` and `kitchen-stations.READ` at `OUTLET` scope.
- Item transitions use `POST /api/v1/kot-items/{id}/transition` and `kot-items.TRANSITION` at `OUTLET` scope.
- Whole-KOT cancellation uses `POST /api/v1/kots/{id}/transition` to `CANCELLED` and `kot.TRANSITION` at `OUTLET` scope.
- KOT void uses `POST /api/v1/kots/{id}/void` and `kot.VOID` at `OUTLET` scope.

The API derives the outlet from the authorized request context. Query filters do not expand the user's outlet. The KDS loads only the selected outlet's tickets and requests station-filtered KOT lists from the API; the repository applies `stationId` through the KOT-item association. It displays only matching items in that station view.

Missing capabilities fail closed. Station metadata is optional for a KOT reader without kitchen and station read grants; such a reader can still see ticket snapshots, with station IDs as the fallback label.

## Data loading and UI behavior

- Context and capabilities must be ready before any KOT request is made.
- KOT list pagination is followed until all pages are read. Ticket details are fetched with bounded concurrency.
- Initial load, explicit refresh, station filter changes, successful transitions, and realtime reconnection fetch authoritative API data.
- The board groups known backend statuses, including completed and terminal tickets present in the outlet. A new backend status is shown safely rather than discarded.
- Cards show the KOT number, order ID, type, table/customer reference, priority, notes, item snapshots, quantity, modifiers, special instructions, station, and available server timestamps.
- The elapsed display is derived from the backend `createdAt` timestamp and is informational only.
- Context changes clear ticket data, station data, pending actions, and channel subscriptions before loading the new scope. Responses from the prior context are ignored.
- The application refresh-token/session handling and `RealtimeService` own connection authentication and lifecycle. The KDS subscribes to the existing `operations.kitchen.outlet.<outletId>` channel and reloads after reconnect.

## Conflicts and offline behavior

The backend locks the parent KOT row while processing an item transition and derives aggregate status inside the transaction. The client does not optimistically change an item or retry a rejected transition. On `400`, `404`, or `409`, it explains that the queue may have changed and reloads authoritative data. Other errors use the normalized API error message. Offline mutations are not queued and never show success without a backend response.

## Realtime limitation

**KOT push is not supported by the current backend.** Kitchen use cases do not publish KOT events and the integration event catalog has no KOT producer. The channel is retained for the existing authorized realtime context, but it is not treated as a KOT event source. The KDS relies on initial load, manual refresh, mutation reconciliation, and reconnect refresh; no synthetic producer or polling loop is added.

## History and audit

The backend writes KOT-item status history for each item transition and writes `KOT_ITEM_STATUS_CHANGED` audit records with actor, tenant/outlet scope, request context, and derived KOT status. When the aggregate KOT state changes, it also writes KOT status history and the matching KOT audit action. Whole-KOT void writes `KOT_VOIDED` history and audit with the supplied reason. The client creates no duplicate audit records.

## Known contract boundaries

- KOT creation remains in the existing Orders flow.
- Whole-KOT cancellation is an explicit KDS action backed by the existing transition API; item cancellation remains available for individual work items.
- Reprint, hold, bump, recall, automatic reassignment, and offline synchronization are not added by this KDS slice.
- KOT void is supported by the existing KOT endpoint and is available only when the outlet capability is granted.
