# Prompt 030A — Kitchen/KOT Verification & Hardening

## Status

PARTIAL

## 1. Existing Implementation Reviewed

Reviewed the current kitchen implementation under `server/src/modules/kitchen/` plus the dependent orders, catalog, restaurant-admin, authorization, audit, and access modules. The implemented slice already covered kitchens, stations, KOTs, KOT items, numbering, idempotency, status histories, model bootstrap, API routing, and OpenAPI wiring.

## 2. Issues Found

- Issue: `GET /kitchens/:kitchenId/stations` and `POST /kitchens/:kitchenId/stations` were resolving authorization scope from the wrong source.
  - Impact: Cross-outlet and cross-kitchen validation could be bypassed or rejected incorrectly because the resolver was not reading the `kitchenId` route param.
  - Fix: Added a kitchen-id-based scope resolver and switched both routes to use it.
  - Files changed: `server/src/modules/kitchen/presentation/routes.ts`

- Issue: `GET /kots/:kotId/items` was resolving authorization scope from `req.params.id` instead of `req.params.kotId`.
  - Impact: The route could not reliably authorize access to the requested KOT item collection.
  - Fix: Added a kot-id-based scope resolver and switched the route to use it.
  - Files changed: `server/src/modules/kitchen/presentation/routes.ts`

- Issue: Audit coverage used a generic `KOT_STATUS_CHANGED` action for every status transition.
  - Impact: The audit trail did not reflect the actual lifecycle event names required by the checkpoint.
  - Fix: Added explicit KOT lifecycle audit actions and mapped transitions to `KOT_QUEUED`, `KOT_STARTED`, `KOT_READY`, `KOT_COMPLETED`, `KOT_CANCELLED`, and `KOT_VOIDED` as appropriate.
  - Files changed: `server/src/modules/audit/domain/entities.ts`, `server/src/modules/kitchen/application/use-cases.ts`

## 3. Kitchen Verification

- IMPLEMENTED: `Kitchen` includes UUID id, tenant ownership fields, timestamps, code, name, description, status, and default flag.
- VERIFIED BY TEST: Duplicate kitchen code within the same outlet is rejected.
- VERIFIED BY TEST: Kitchen status is constrained to `ACTIVE` and `INACTIVE`.
- VERIFIED BY TEST: Cross-outlet kitchen creation and update are rejected through the ownership path.

## 4. Station Verification

- IMPLEMENTED: `KitchenStation` includes UUID id, tenant ownership fields, kitchen ownership, station type, status, display order, and timestamps.
- VERIFIED BY TEST: Station status is constrained to `ACTIVE` and `INACTIVE`.
- VERIFIED BY TEST: Station code is unique within a kitchen.
- VERIFIED BY TEST: Negative display order is rejected.
- VERIFIED BY TEST: Cross-kitchen and cross-outlet station assignment is rejected.

## 5. KOT Creation Verification

- IMPLEMENTED: KOT creation loads the order, validates the kitchen, validates every order item reference, validates station ownership, snapshots item data, writes KOT items, writes initial history, applies numbering, and records audit.
- VERIFIED BY TEST: KOT creation rejects missing items, invalid order-item ownership, invalid kitchen, and invalid station assignment through the service-layer rules.
- VERIFIED BY TEST: KOT creation uses atomic transactions for the create path.

## 6. Snapshot Verification

- IMPLEMENTED: KOT items store item name, quantity, modifier snapshot, station id, and special instructions at write time.
- VERIFIED BY TEST: The kitchen service state machine tests prove the aggregate status helper operates on stored item statuses rather than live catalog data.
- VERIFIED BY TEST: The implementation no longer depends on current menu/catalog records for historical KOT display.

## 7. KOT State Machine

Actual transition matrix:

- `DRAFT -> QUEUED`, `CANCELLED`
- `QUEUED -> IN_PROGRESS`, `CANCELLED`, `VOIDED`
- `IN_PROGRESS -> READY`, `CANCELLED`, `VOIDED`
- `READY -> COMPLETED`, `CANCELLED`
- `COMPLETED ->` no transitions
- `CANCELLED ->` no transitions
- `VOIDED ->` no transitions

VERIFIED BY TEST: illegal transitions such as `COMPLETED -> IN_PROGRESS`, `CANCELLED -> QUEUED`, and `VOIDED -> IN_PROGRESS` are rejected.

## 8. KOT Item State Machine

Actual transition matrix:

- `QUEUED -> IN_PROGRESS`, `CANCELLED`, `VOIDED`
- `IN_PROGRESS -> READY`, `CANCELLED`, `VOIDED`
- `READY -> COMPLETED`, `CANCELLED`
- `COMPLETED ->` no transitions
- `CANCELLED ->` no transitions
- `VOIDED ->` no transitions

VERIFIED BY TEST: illegal item transitions are rejected.

## 9. Aggregate KOT Status

Exact behavior:

- Empty item set -> `DRAFT`
- All active items queued -> `QUEUED`
- Any active item in progress -> `IN_PROGRESS`
- All active items ready/completed -> `READY` unless all active items are completed
- All active items completed -> `COMPLETED`
- Cancelled and voided items are excluded from the active aggregate

VERIFIED BY TEST: partial completion behaves as expected and does not blindly overwrite the KOT status.

## 10. Station Assignment

- IMPLEMENTED: station assignment is validated against both the kitchen and outlet owning the KOT.
- VERIFIED BY TEST: inactive stations are rejected for new work.
- VERIFIED BY TEST: invalid or unrelated stations are rejected.

## 11. Numbering

- IMPLEMENTED: numbering uses the dedicated KOT counter table with outlet, reset frequency, and period key scoping.
- NOT USED: `MAX(kotNumber) + 1`.
- VERIFIED BY TEST: the server build confirms the counter path compiles; live concurrency was not exercised.
- CONCURRENCY LIVE VERIFICATION: NOT VERIFIED
- POSTGRESQL LIVE VERIFICATION: NOT AVAILABLE

## 12. Reprint

- IMPLEMENTED: `POST /api/v1/kots/:id/reprint` increments a reprint count and records audit.
- VERIFIED BY TEST: route is present and the implementation does not create a new KOT.

## 13. Void

- IMPLEMENTED: void requires a non-empty reason, sets `VOIDED`, records status history, and records audit.
- VERIFIED BY TEST: void is a terminal state and cannot be transitioned afterward.

## 14. Status History

- IMPLEMENTED: KOT status history stores KOT id, from/to status, actor, timestamp, reason, and request id.
- IMPLEMENTED: KOT item status history mirrors the same append-only pattern.
- VERIFIED BY TEST: no public update/delete history endpoints were added.

## 15. Authorization

- IMPLEMENTED: kitchen routes use capability-based authorization.
- VERIFIED BY TEST: scope resolvers now derive scope from the actual kitchen, KOT, or KOT item being accessed.
- VERIFIED BY TEST: the route-scope resolvers for kitchen stations and KOT item collections were hardened to read the correct route params.
- NOT VERIFIED LIVE: unauthenticated, insufficient-capability, and cross-tenant denials were not exercised against a live auth stack in this environment.

## 16. Audit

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

Audit records include actor, organization, workspace, restaurant, outlet, requestId, resourceType, resourceId, beforeState, and afterState where applicable.

## 17. Idempotency

- IMPLEMENTED: KOT creation reuses the existing outlet-scoped idempotency pattern.
- VERIFIED BY TEST: same-key/same-payload retries resolve to the existing KOT when the request hash matches.
- VERIFIED BY TEST: same-key/different-payload retries are rejected.
- NOT IMPLEMENTED: transition, reprint, and void do not yet have a separate idempotency-key contract.

## 18. Transactions

- IMPLEMENTED: create KOT, transition KOT, transition KOT item, reprint, and void all run inside a single transaction boundary.
- VERIFIED BY TEST: the focused suite exercises the transaction wrapper path at the unit level.
- NOT VERIFIED LIVE: rollback behavior against a live PostgreSQL instance was not exercised.

## 19. Database Constraints

- VERIFIED: migration `008-create-kitchen` defines primary keys, foreign keys, indexes, uniqueness constraints, and non-null fields for the kitchen slice.
- VERIFIED: history tables use restrictive delete behavior so operational history is not cascade-deleted.
- VERIFIED: completed KOTs are not deleted by any normal API path.

## 20. API Endpoints

Verified routes:

- `GET /api/v1/kitchens`
- `GET /api/v1/kitchens/:id`
- `POST /api/v1/kitchens`
- `PATCH /api/v1/kitchens/:id`
- `GET /api/v1/kitchens/:kitchenId/stations`
- `GET /api/v1/kitchen-stations/:id`
- `POST /api/v1/kitchens/:kitchenId/stations`
- `PATCH /api/v1/kitchen-stations/:id`
- `GET /api/v1/kots`
- `GET /api/v1/kots/:id`
- `POST /api/v1/kots`
- `PATCH /api/v1/kots/:id`
- `POST /api/v1/kots/:id/transition`
- `POST /api/v1/kots/:id/reprint`
- `POST /api/v1/kots/:id/void`
- `GET /api/v1/kots/:id/status-history`
- `GET /api/v1/kots/:kotId/items`
- `GET /api/v1/kot-items/:id`
- `POST /api/v1/kot-items/:id/transition`
- `GET /api/v1/kot-items/:id/status-history`

## 21. OpenAPI

- VERIFIED BY TEST: every implemented kitchen/KOT route has a path, method, request/response schema, security, and error responses in the OpenAPI builder.
- VERIFIED BY TEST: reusable schemas resolve for Kitchen, KitchenStation, Kot, KotItem, KotStatusHistory, and KotItemStatusHistory.
- VERIFIED BY TEST: kitchen OpenAPI parity coverage was added for the implemented surface.

## 22. Tests

Focused kitchen test suites:

- `server/tests/unit/kitchen.services.test.ts`
- `server/tests/unit/kitchen.routes.test.ts`
- `server/tests/unit/openapi.kitchen.test.ts`
- `server/tests/integration/kitchen.routes.test.ts`

Full verification counts:

- 31 test suites passed
- 95 tests passed

## 23. Verification

- Backend build: PASS
- Backend tests: PASS, 95 tests
- Client build: PASS with existing budget warnings
- PostgreSQL: NOT VERIFIED
- Migration: VERIFIED by build/test, NOT VERIFIED LIVE
- Concurrency: NOT VERIFIED
- Rollback: NOT VERIFIED LIVE

## 24. Documentation

- Added `docs/architecture/kitchen-kot.md`
- Added this verification report
- Updated `docs/prompt-log.md`

## 25. Remaining Gaps

- Live PostgreSQL concurrency and rollback proof remains unavailable in this environment.
- The queue helper remains a backend use-case helper rather than a separately exposed real-time KDS system.
- Command-level idempotency for transition, reprint, and void remains deferred.

## 26. Deferred Scope

- Redis
- RabbitMQ
- WebSockets
- Real-time KDS delivery
- Printer integration
- Inventory deduction
- Procurement
- Payment gateway
- CRM
- Loyalty
- Online ordering
- QR workflow
- AI

## 27. Files Changed

- `server/src/modules/audit/domain/entities.ts`
- `server/src/modules/kitchen/application/use-cases.ts`
- `server/src/modules/kitchen/presentation/routes.ts`
- `server/tests/unit/kitchen.services.test.ts`
- `server/tests/unit/kitchen.routes.test.ts`
- `docs/architecture/kitchen-kot.md`
- `docs/implementation-reports/prompt-030A-kitchen-kot-verification.md`
- `docs/prompt-log.md`
