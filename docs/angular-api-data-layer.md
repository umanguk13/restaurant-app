# Angular API / Data Layer Foundation

## Objective

This foundation establishes a clean frontend data-access architecture so the current mock-driven Angular UX can evolve toward a real backend contract without rewriting the application structure.

## Current audit summary

The repository already has a central HTTP stack:

- `provideHttpClient()` is configured in [client/src/app/app.config.ts](../client/src/app/app.config.ts)
- a bearer-token auth interceptor exists in [client/src/app/core/interceptors/auth.interceptor.ts](../client/src/app/core/interceptors/auth.interceptor.ts)
- an API base URL token exists via [client/src/app/core/tokens/api-base-url.token.ts](../client/src/app/core/tokens/api-base-url.token.ts)
- the app uses domain services with deterministic mock data across the existing feature modules

This means the main gap is not HTTP capability; it is a clear layer boundary between feature services and the transport implementation.

## Target architecture

The intended architecture is:

```
UI Components
  ↓
Feature / Application Services
  ↓
Domain Data Sources
  ├── MockDataSource
  └── ApiDataSource
  ↓
Shared ApiClient
  ↓
Backend API
```

The application defaults to mock data and keeps the same contract-ready service boundaries for a future API implementation.

## Shared API configuration

The API layer is centralized with:

- base URL
- API version
- environment
- timeout placeholder
- future request metadata support

The configuration is intentionally thin and compatible with the current project structure.

## Canonical contract source

The shared domain and API contract types now live in [client/src/app/core/api/api.contracts.ts](../client/src/app/core/api/api.contracts.ts) and are re-exported through the existing [client/src/app/core/api/api.types.ts](../client/src/app/core/api/api.types.ts) entrypoint for compatibility.

That contract file defines:

- canonical entities and ownership scopes
- UUID-based identifiers
- list, single, mutation, and error envelopes
- query, pagination, and context contracts
- CRUD service interfaces for the future API-backed services

## HTTP client

The shared ApiClient service centralizes:

- URL generation
- auth header injection
- restaurant/outlet header support
- request ID generation
- error normalization

The API layer does not remove current mock services; it creates a clean place for future backend clients to plug in.

## Error model

API errors are normalized to a frontend-friendly model with:

- code
- message
- status
- requestId
- details

This prevents raw backend error payloads from leaking directly into the feature layer.

## Response and pagination model

The project now supports:

- resource responses
- collection responses
- pagination metadata
- list query conventions

This keeps future list endpoints typed without forcing all domain services into a single giant query model.

## Mock / API boundary

The mock-data path remains the default for development and UI preview. Future data sources can be introduced behind the same service contract without the UI caring whether it is using mock, cached, or network data.

## Authentication integration

The API foundation respects the existing auth behavior by integrating with the current token state and preserving the current bearer-token interceptor logic.

## Offline integration

The API foundation is designed to coexist with the offline-first UX introduced in Prompt 016 instead of duplicating connection logic in each feature component.

## Security and observability

The data layer intentionally avoids logging sensitive values and prepares for:

- request IDs
- endpoint-aware error handling
- structured support diagnostics

## Future work

Planned follow-up work includes:

- domain-level API services for restaurant, menu, orders, and customers
- real API data source implementations behind the same contracts
- frontend loading/error states at the service boundary
- stricter pagination/filter contracts per domain
