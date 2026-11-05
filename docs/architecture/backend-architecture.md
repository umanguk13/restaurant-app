# Backend Architecture

The backend foundation follows Clean Architecture boundaries and keeps the Angular frontend unchanged.

## Structure

- Presentation: Express routes, controllers, and request/response translation
- Application: future use cases and DTOs
- Domain: future business entities, repository interfaces, and domain services
- Infrastructure: Sequelize, PostgreSQL, logging, OpenAPI, and other framework-specific integrations

## Dependency direction

Presentation -> Application -> Domain

Infrastructure may implement interfaces defined by inner layers, but inner layers do not import infrastructure details.

## Current foundation

- `server/src/app.ts` creates the Express application
- `server/src/server.ts` loads config and starts the HTTP server
- `server/src/config/` centralizes environment and database configuration
- `server/src/infrastructure/database/` contains Sequelize initialization
- `server/src/modules/auth/` contains authentication, identity, and session handling
- `server/src/modules/authorization/` contains capability resolution and scope enforcement
- `server/src/modules/access/` contains users, roles, permissions, and assignments
- `server/src/modules/tenancy/` contains organizations, workspaces, restaurants, and outlets
- `server/src/modules/audit/` contains the append-only audit trail, query APIs, sanitization, and best-effort persistence
- `server/src/middleware/` contains request ID, logging, context, not-found, validation, and error handling
- `server/src/routes/` composes health, tenancy, access-control, and auth endpoints under `/api/v1`
- `server/src/infrastructure/openapi/` exposes the initial OpenAPI/Swagger foundation

## Request flow

1. Basic security middleware
2. Request ID middleware
3. Request logging middleware
4. Body parsing
5. Context extraction
6. Authentication middleware when an access token is required
7. Authorization middleware when a capability is required
8. Audit logging on mutating/security-sensitive paths
9. API routes
10. 404 handler
11. Centralized error handler

## Database strategy

- Sequelize is used as the ORM foundation.
- The application does not call `sequelize.sync()`.
- Migrations are the source of truth for schema evolution.
- Business models now exist for tenancy, access-control, and authentication.
- Audit records are stored separately as append-only history with tenant-aware filters and scoped read access.
- Authorization is evaluated centrally from the normalized permission catalog and scoped role assignments.

## Authentication foundation

- Authentication is handled separately from authorization.
- Passwords are hashed with bcrypt.
- Refresh tokens are stored as SHA-256 hashes for deterministic lookup.
- Access tokens are JWTs with minimal identity claims.
- Session records track refresh-token rotation and revocation.
- Request context now carries authenticated user and session identifiers when a bearer token is present.

## Testing strategy

- Jest and Supertest are configured for backend integration tests.
- The current tests cover liveness, readiness, request IDs, unknown routes, configuration validation, tenancy, access-control, and authentication foundations.
- Audit service and authorization-denial logging coverage exist as focused unit/integration tests.
- Authorization unit and middleware tests cover scoped capability resolution and fail-closed behavior.

## Future domain module pattern

Future business domains should follow:

- `domain/`
- `application/`
- `infrastructure/`
- `presentation/`

That pattern is reserved for later prompts and is not yet populated with restaurant business CRUD.