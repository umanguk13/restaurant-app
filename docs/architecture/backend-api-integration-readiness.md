# Backend API Integration Readiness

This is the current contract starting point for the Angular integration
phase. It describes implemented configuration and transport conventions; it
does not certify runtime behavior for every endpoint. Refer to
[`api-contract.md`](./api-contract.md), the generated OpenAPI document, and
individual route validators for resource-specific details.

## Base URL and version

The default API root is `/api/v1`. Configure the prefix and version with
`API_PREFIX` and `API_VERSION`; the external origin and port depend on the
deployment (`HOST`, `PORT`, defaults `0.0.0.0` and `3000`). The app mounts API
routes beneath `${API_PREFIX}/${API_VERSION}`.

Health endpoints include `/health` and `/health/readiness` under the API root.
Readiness requires PostgreSQL; Redis may be disabled or degraded according to
the runtime's supported degradation policy.

## Authentication and refresh

Authenticated HTTP routes use bearer access tokens. Obtain tokens through
`POST /auth/login`, refresh through `POST /auth/refresh`, revoke the active
session through authenticated `POST /auth/logout`, inspect the current user
through `GET /auth/me`, and change the password through authenticated
`PATCH /auth/password`.

Access/refresh lifetimes are configurable with `JWT_ACCESS_EXPIRES_IN` and
`JWT_REFRESH_EXPIRES_IN` (defaults are 15 minutes and 30 days). Refresh
requests use the refresh-token flow; the server verifies and rotates session
credentials. The Angular client must not treat context headers as a substitute
for a valid access token or server-side authorization.

## Context and correlation

Requests may include the scope identifiers relevant to the operation:

- `X-Organization-Id`
- `X-Workspace-Id`
- `X-Restaurant-Id`
- `X-Outlet-Id`

These are requested context, not authority. The authenticated identity,
assignment, capability, and persisted ownership checks determine access.
Changing or adding a header must never widen the user's scope.

`X-Correlation-Id` accepts 1–128 alphanumeric characters or `.`, `_`, `:`,
and `-`. If omitted, the server generates an identifier and returns it in the
response header. `X-Request-Id` is also surfaced in the normalized error
envelope. Do not send secrets in either identifier.

## Pagination and responses

List endpoints commonly accept `page` and `pageSize` (where supported by the
route; typical defaults are page 1 and 20 items, with a maximum of 100).
Resource filters and sort fields are route-specific. A typical list response
is `{ data, pagination: { page, pageSize, total, totalPages } }`; single
resources use `{ data }`. Check each endpoint's OpenAPI schema and validator
instead of assuming every resource has the same query options.

## Errors

Errors use an envelope containing `error.code`, `error.message`,
`error.details`, `error.requestId`, `error.correlationId`, and top-level
`requestId`/`correlationId`. Production-like responses omit error details for
server errors. The client should handle at least validation, unauthorized,
forbidden, conflict, rate-limit, not-found, and service-unavailable statuses
without depending on internal exception text.

## Idempotency

Use `Idempotency-Key` only on commands whose route contract requires or
supports it. Replay and conflict behavior is command-specific. The client
should preserve the same key when retrying the same command and must not
assume support solely because another route uses the header. Verify command
schemas and OpenAPI before enabling retries.

## WebSocket and realtime authentication

The realtime endpoint is `/api/v1/realtime` (using configured prefix/version)
over `ws` or `wss`. The gateway expects the `restaurant-realtime.v1`
subprotocol and a second `bearer.<access-token>` subprotocol. The connection
request selects `restaurantId` and optional `outletId` in its URL query.
Tenant headers, if supplied, must match the authenticated scope; they cannot
grant broader access. Subscribe/unsubscribe commands and available channels
are defined by the realtime protocol and channel registry.

The registry currently includes event channels such as
`operations.orders`, `kitchen`, `payments`, `notifications`, `inventory`,
`procurement`, `customers`, `loyalty`, `feedback`, `crm`, `workforce`, and
`stored-value`. A registry entry alone does not prove a producer exists.
`ORDER_PLACED` and `ORDER_STATUS_CHANGED` are the integration-layer producer
events currently identified in the catalog; channel-by-channel production
coverage remains a runtime acceptance item.

## Uploads and attachments

The backend exposes attachment metadata operations for supported domains.
Those APIs accept storage references such as `storageKey`; a binary upload
transport, object-store contract, and browser upload flow are not established
as a common platform contract here. Do not assume that an attachment metadata
endpoint uploads or validates the referenced bytes.

## Public versus authenticated APIs

Most administration and operational routes require authentication and
capabilities. Public endpoints are explicit route families (for example,
public online-ordering flows); they must not be treated as general
unauthenticated access to customer, restaurant, or tenant data. Use the
generated OpenAPI security declarations and route middleware to determine
which individual operation is public.

## OpenAPI

The OpenAPI specification is generated from
`server/src/infrastructure/openapi/openapi.ts` and domain builders. When
enabled, it is served at `/api-docs` outside the versioned API root. Runtime
route and validator behavior remains the source of truth for parity checks.
The Angular integration should pin its client types to a reviewed generated
contract, not infer undocumented operations.

## Environment configuration

Use deployment-provided configuration; never embed secrets in the client or
container image. Relevant server configuration groups include:

- `HOST`, `PORT`, `API_PREFIX`, `API_VERSION`, `CORS_ALLOWED_ORIGINS`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, issuer/audience and token
  lifetimes
- `DATABASE_URL` or `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`,
  pool and TLS settings
- `REDIS_ENABLED`, `REDIS_URL` or host/port/database/credentials, timeouts,
  and idempotency TTL
- `REALTIME_*`, `DISTRIBUTED_RATE_LIMITS_ENABLED`, and per-operation rate
  limits
- request/body limits, proxy trust, HSTS, content-security policy, and
  shutdown/request timeouts

See `.env.example` for variable names and safe placeholders; validate
configuration with `npm run config:validate`. Do not use example values in
production.

## Integration gate status

The API surface and transport conventions are ready for frontend planning,
but the Prompt 050 runtime integration gate remains **PARTIAL** until the
dedicated PostgreSQL, Redis, realtime, security, migration, Linux shutdown,
and full regression evidence listed in
[`prompt-050-deferred-items.md`](./prompt-050-deferred-items.md) is complete.
