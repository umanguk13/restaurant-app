# Prompt 021 - Backend Repository & Clean Architecture Foundation

**Status:** COMPLETE

## Existing repository/backend structure found

The repository already contained a legacy Express/PostgreSQL backend under `server/` with CRM-oriented routes, controllers, services, migrations, and Swagger utilities. The frontend remained the primary product surface and was left intact.

## Files created

- `server/src/app.ts`
- `server/src/server.ts`
- `server/src/config/app.config.ts`
- `server/src/config/database.config.ts`
- `server/src/config/env.ts`
- `server/src/config/index.ts`
- `server/src/shared/errors/app-error.ts`
- `server/src/shared/errors/error-codes.ts`
- `server/src/shared/logger/logger.ts`
- `server/src/shared/http/api-response.ts`
- `server/src/shared/http/request-context.ts`
- `server/src/shared/validation/validation.ts`
- `server/src/infrastructure/database/sequelize.ts`
- `server/src/infrastructure/database/index.ts`
- `server/src/infrastructure/database/migrations/.gitkeep`
- `server/src/infrastructure/database/seeders/.gitkeep`
- `server/src/infrastructure/openapi/openapi.ts`
- `server/src/middleware/request-id.middleware.ts`
- `server/src/middleware/request-logging.middleware.ts`
- `server/src/middleware/context.middleware.ts`
- `server/src/middleware/not-found.middleware.ts`
- `server/src/middleware/error.middleware.ts`
- `server/src/routes/index.ts`
- `server/src/routes/health.routes.ts`
- `server/src/types/express.d.ts`
- `server/tsconfig.spec.json`
- `server/jest.config.cjs`
- `server/tests/integration/health.test.ts`
- `server/tests/integration/http.test.ts`
- `server/tests/unit/config.test.ts`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/backend-development.md`
- `Dockerfile`
- `docs/implementation-reports/prompt-021-backend-foundation.md`

## Files modified

- `package.json`
- `.env.example`
- `README.md`
- `server/tsconfig.json`
- `server/src/app.ts`

## Backend architecture implemented

The backend now has a clean foundation with separated responsibilities for configuration, infrastructure, middleware, routing, logging, validation, OpenAPI, and server startup. The application entrypoint is separate from the server bootstrap entrypoint.

## Clean Architecture dependency rules implemented

- Presentation depends on application-facing contracts and infrastructure adapters only through composition.
- Domain-specific CRUD was intentionally not added.
- Express-specific concerns stay in middleware and routes.
- `process.env` is isolated to the config layer.
- Sequelize is isolated to infrastructure.

## Configuration implementation

Centralized, typed startup configuration now lives under `server/src/config/`. The config layer validates environment values, exposes API prefix/version settings, manages body size and CORS options, and determines whether PostgreSQL is configured.

## Sequelize/PostgreSQL implementation

Sequelize is now the backend database foundation. A `DatabaseManager` abstraction provides `connect()`, `authenticate()`, `close()`, and configuration inspection. The application does not call `sequelize.sync()`.

## Migration setup

Migration folders were created under `server/src/infrastructure/database/migrations/` and `server/src/infrastructure/database/seeders/`. No business migrations were created in this prompt.

## Middleware implemented

- request ID generation and propagation
- request logging
- request context extraction
- 404 handling
- centralized error handling
- request validation foundation

## Request context implementation

The request lifecycle now carries optional organization, workspace, restaurant, outlet, and request ID values from the canonical headers.

## Error handling implementation

The backend returns the canonical error envelope with `code`, `message`, `details`, and `requestId`. Validation, not-found, conflict, database, and unexpected errors are normalized through one handler.

## Logging implementation

Structured logging is handled by `pino` with request-aware middleware. Sensitive headers and payload fields are redacted.

## OpenAPI implementation

An initial OpenAPI 3.0.3 foundation documents the health and readiness endpoints and reusable schemas.

## Testing implementation

Jest and Supertest were configured for backend integration and unit tests. The current suite covers health, readiness, request IDs, unknown routes, and configuration validation.

## Docker implementation

A production-oriented multi-stage `Dockerfile` was added for the backend and frontend build output.

## Health/readiness endpoints

- `GET /api/v1/health`
- `GET /api/v1/health/readiness`

## Commands executed

- `npm install --legacy-peer-deps sequelize pino pino-http helmet`
- `npm install --legacy-peer-deps -D tsx jest ts-jest supertest @types/jest @types/supertest`
- `npm run server:build`
- `npm run server:test`
- `npm run build:client`

## Build results

- Backend TypeScript build succeeded.
- Backend tests passed.
- Angular frontend build succeeded.

## Test results

- 3 backend test suites passed.
- 7 backend tests passed.

## Any warnings/errors

- The Angular build still reports existing bundle-budget warnings.
- No backend test failures remained after the Jest config update.

## Any limitations

- No live PostgreSQL instance was used during this validation pass, so the readiness failure path was verified through a mocked database manager rather than a real server.
- Business-domain CRUD, authentication, authorization enforcement, Redis, RabbitMQ, WebSockets, and Module Federation were intentionally not implemented.

## Explicit confirmation of non-implementation

- business domain models: not implemented
- business CRUD: not implemented
- authentication: not implemented
- authorization enforcement: not implemented
- Redis: not implemented
- RabbitMQ: not implemented
- WebSockets: not implemented
- Module Federation: not implemented

## Recommended next implementation step

Implement the first real backend domain module, starting with restaurant/workspace/organization identity boundaries and the minimum read-only query contracts needed by the frontend.