# Prompt 034 - Online Ordering, QR Ordering & Ordering Session Backend Foundation

Status: COMPLETE

## Scope

- Add an online-ordering backend foundation as an entry channel into the existing restaurant platform.
- Reuse the existing Orders, Catalog, Restaurant Administration, Authorization, Audit, and Tenancy architecture instead of creating a parallel order system.
- Add backend support for online ordering channels, QR/table ordering, and ordering sessions.
- Provide public session and order entry points that delegate into the existing orders module.

## Completed

- Created a new `server/src/modules/online-ordering/` backend module with domain, persistence, application, presentation, and export wiring.
- Added persisted online-ordering channels, ordering tables, and ordering sessions.
- Added admin routes for channel, table, and session management with scoped authorization.
- Added public session creation and public session lookup routes.
- Added public order creation from an ordering session and delegated the actual order write to the existing orders use case.
- Reused the existing restaurant settings model for online ordering and QR configuration checks.
- Added the `online-ordering` capability family to the scoped permission model.
- Registered the new online-ordering models in application bootstrap and added the router to the API surface.
- Added OpenAPI paths and schemas for the new online-ordering admin and public endpoints.
- Enforced that sessions cannot be created or used against inactive channels, and that table-linked sessions stay within the correct restaurant and outlet scope.
- Removed public-order tenant identifiers from the client request shape and resolved tenant scope from the active session instead.

## Validation Results

- `npm run server:build`: passed
- `npx tsc -p server/tsconfig.json --noEmit`: passed

## Files Changed

- [server/src/modules/online-ordering/domain/entities.ts](../../server/src/modules/online-ordering/domain/entities.ts)
- [server/src/modules/online-ordering/domain/repositories.ts](../../server/src/modules/online-ordering/domain/repositories.ts)
- [server/src/modules/online-ordering/infrastructure/models.ts](../../server/src/modules/online-ordering/infrastructure/models.ts)
- [server/src/modules/online-ordering/infrastructure/mappers.ts](../../server/src/modules/online-ordering/infrastructure/mappers.ts)
- [server/src/modules/online-ordering/infrastructure/repositories.ts](../../server/src/modules/online-ordering/infrastructure/repositories.ts)
- [server/src/modules/online-ordering/infrastructure/migrations/008-create-online-ordering.ts](../../server/src/modules/online-ordering/infrastructure/migrations/008-create-online-ordering.ts)
- [server/src/modules/online-ordering/application/use-cases.ts](../../server/src/modules/online-ordering/application/use-cases.ts)
- [server/src/modules/online-ordering/presentation/validators.ts](../../server/src/modules/online-ordering/presentation/validators.ts)
- [server/src/modules/online-ordering/presentation/controllers.ts](../../server/src/modules/online-ordering/presentation/controllers.ts)
- [server/src/modules/online-ordering/presentation/routes.ts](../../server/src/modules/online-ordering/presentation/routes.ts)
- [server/src/modules/online-ordering/index.ts](../../server/src/modules/online-ordering/index.ts)
- [server/src/modules/access/domain/entities.ts](../../server/src/modules/access/domain/entities.ts)
- [server/src/modules/access/domain/capabilities.ts](../../server/src/modules/access/domain/capabilities.ts)
- [server/src/infrastructure/database/model-bootstrap.ts](../../server/src/infrastructure/database/model-bootstrap.ts)
- [server/src/routes/index.ts](../../server/src/routes/index.ts)
- [server/src/infrastructure/openapi/openapi.ts](../../server/src/infrastructure/openapi/openapi.ts)
- [server/src/infrastructure/openapi/online-ordering.openapi.ts](../../server/src/infrastructure/openapi/online-ordering.openapi.ts)

## Notes

- The foundation intentionally treats online ordering and QR ordering as an entry channel into the existing order lifecycle, not as a separate order system.
- The public order path is session-driven so tenant scope is derived from the ordering context rather than being supplied directly by the client.
