# Frontend / Backend API Contract

This document records the contract consumed by the Angular authentication and
HTTP foundation. The Express routes and generated OpenAPI document are the
runtime source of truth; this is not a replacement API specification.

## API root and configuration

The versioned API root is `/api/v1`. Angular's `apiBaseUrl` includes the full
root, for example `http://localhost:3000/api/v1` in development. Production
builds must provide `window.__RESTAURANT_APP_CONFIG__` before the application
starts, including an HTTPS `apiBaseUrl`. Configuration contains public URLs
and feature flags only, never credentials or signing keys.

The implementation currently defines the WebSocket URL as the API root plus
`/realtime`; the REST client does not derive or send authentication data in
query parameters.

## Authentication

All JSON examples use placeholders. No real credentials or tokens belong in
source control, documentation, URLs, logs, or analytics.

### Login

`POST /api/v1/auth/login` is public and expects an email and password:

```http
POST /api/v1/auth/login
Content-Type: application/json
X-Correlation-Id: <client-generated-correlation-id>
```

```json
{ "email": "user@example.test", "password": "<password>" }
```

Successful response (`200`):

The `expiresIn` number below is illustrative; the backend configuration is
authoritative for the actual lifetime.

```json
{
  "data": {
    "accessToken": "<short-lived-access-token>",
    "refreshToken": "<rotating-refresh-token>",
    "tokenType": "Bearer",
    "expiresIn": 300,
    "sessionId": "<session-uuid>",
    "user": {
      "id": "<user-uuid>",
      "organizationId": "<organization-uuid>",
      "email": "user@example.test",
      "firstName": "Example",
      "lastName": "User",
      "displayName": null,
      "phone": null,
      "status": "ACTIVE"
    }
  }
}
```

The backend validates credentials and creates the session. Invalid credentials
return `401`; request validation failures return `400`.

### Refresh

`POST /api/v1/auth/refresh` is public to the bearer-auth middleware and accepts
the current refresh token in JSON. Refresh tokens rotate; callers must replace
the stored token with the returned token:

```json
{ "refreshToken": "<current-refresh-token>" }
```

The successful `200` response has the same `data` shape as login. Invalid,
expired, revoked, or reused refresh tokens fail with `401`. This backend does
not issue an HttpOnly refresh-token cookie.

### Current user

`GET /api/v1/auth/me` requires `Authorization: Bearer <access-token>` and
returns `{ "data": <authenticated-user> }`. The user contains `id`,
`organizationId`, `email`, `firstName`, `lastName`, optional `displayName` and
`phone`, and `status`.

This response does **not** include roles, capabilities, workspace/restaurant/
outlet lists, or a selected restaurant/outlet. The client does not infer or
fabricate any of those values. There is no profile-update route; password
change is `PATCH /api/v1/auth/password`.

### Effective capabilities

`GET /api/v1/auth/capabilities?scopeType=<type>&scopeId=<uuid>` requires a
bearer token and returns
`{ "data": { "scopeType", "scopeId", "capabilities" } }` for the authenticated
user at the requested organization, workspace, restaurant, or outlet:

```json
{
  "data": {
    "scopeType": "RESTAURANT",
    "scopeId": "<restaurant-uuid>",
    "capabilities": [
      { "domain": "orders", "action": "READ", "scope": "RESTAURANT" }
    ]
  }
}
```

The identity is taken only from the validated access token and session. The
endpoint resolves the requested scope in the backend, rejects scopes outside
the authenticated organization, and evaluates active user assignments, roles,
and permissions through the same authorization service used by protected API
routes. The result echoes its validated scope so Angular can verify the
binding. Angular reloads it after a context change, expires its cache after 30
seconds, and fails closed if the request fails or the response is malformed.
This list is for client-side
navigation and UX only, not a substitute for per-request backend authorization.

### Authorized tenant context options

`GET /api/v1/auth/context-options` requires a bearer token and returns:

```json
{
  "data": {
    "organizations": [],
    "workspaces": [],
    "restaurants": [],
    "outlets": []
  }
}
```

The authenticated identity and organization come from the validated session.
The endpoint derives active assignment scopes through the authorization
service and returns active descendants of those scopes, including their
ancestors so the client can validate a complete hierarchy. A broad
organization/workspace/restaurant assignment can expose its corresponding
descendants; a narrower assignment does not expose sibling locations. A user
with no effective assignment receives empty arrays and the Angular shell
fails closed. The endpoint never treats a caller-selected context header as
authorization evidence.

The current session contract identifies one organization, and this endpoint
returns only that organization in `organizations`; cross-organization switching
is not part of the current API contract. Any future multi-organization session
must expand the authenticated identity and authorization contract before the
client can offer an organization selector.

### Logout

`POST /api/v1/auth/logout` requires a bearer access token. The client sends an
empty JSON object; a successful response is:

```json
{ "data": { "revoked": true }, "message": "Logged out" }
```

An already-invalid session can return `401`; Angular still clears local auth
and tenant state in that case.

## Headers and context

For protected API calls, Angular sends:

| Header | Contract |
| --- | --- |
| `Authorization` | `Bearer` access token, held in memory |
| `X-Correlation-Id` | Client-generated UUID when not already supplied; backend validates and echoes it |
| `X-Organization-Id` | Authenticated user's organization, from `/auth/me` |
| `X-Workspace-Id` | Only a workspace selected from backend-provided options |
| `X-Restaurant-Id` | Only a restaurant selected from backend-provided options |
| `X-Outlet-Id` | Only an outlet selected from backend-provided options |

The client removes caller-supplied authorization/context header values before
applying its current session and selected context. Context options are obtained
from the authenticated `/auth/context-options` endpoint. Public routes receive no
bearer or tenant headers. Context headers are request context, not proof of
authorization: backend authentication and authorization middleware remain
authoritative and must validate every resource and scope.

The backend responds with `X-Correlation-Id`. Normalized JSON errors also
include `requestId` and `correlationId`; the client preserves them for
diagnostics. It does not invent an `X-Request-Id` request header.

## Response, pagination, errors, and idempotency

Single-resource responses use `{ "data": object }`. Lists use `data` plus
`pagination` (`page`, `pageSize`, `total`, `totalPages`). Mutations use `data`
and may include a `message`. List endpoints commonly accept `page` and
`pageSize`; resource-specific filters are defined by their route validators
and OpenAPI paths.

The normalized backend error shape is:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to perform this action.",
    "details": {},
    "requestId": "<request-id>",
    "correlationId": "<correlation-id>"
  },
  "requestId": "<request-id>",
  "correlationId": "<correlation-id>"
}
```

In production/staging, backend details are redacted and server errors use
generic messages. The client maps `401` to reauthentication, leaves `403` as a
permission denial, and provides safe messages for conflicts, throttling, and
server/network failures.

`Idempotency-Key` is required or optional only on the mutation routes that
declare it in OpenAPI. It is not added globally by the Angular interceptor.
Auth login/refresh/logout do not use this header.

Usual status conventions include `400` validation, `401` unauthenticated,
`403` forbidden, `404` not found, `409` conflict, `429` rate limit, `500`
unexpected server error, and `503` dependency/service unavailable. Exact
statuses remain route-specific.

## Public and authenticated endpoints

The OpenAPI document uses bearer authentication by default, with explicit
public exceptions. Public ordering-session operations are unguarded in the
Express router and are now explicitly marked `security: []` in OpenAPI. The
current public routes relevant to the client foundation are:

- `GET /api/v1/health` and `GET /api/v1/health/readiness`
- `POST /api/v1/auth/login` and `POST /api/v1/auth/refresh`
- `GET /api/v1/auth/context-options` and `GET /api/v1/auth/capabilities`
- `/api/v1/public/ordering-sessions` and its session, menu, and order routes

The Angular interceptor recognizes these known public routes rather than
treating every `/public/*` URL as unauthenticated. `/auth/logout`, `/auth/me`,
`/auth/password`, tenancy, access-control, and other protected routes require
bearer authentication. This list is scoped to the current backend route
metadata and must be revisited when the OpenAPI surface changes.

## WebSocket authentication

The existing realtime gateway accepts WebSocket upgrades at
`/api/v1/realtime`, using the `restaurant-realtime.v1` protocol and a
`bearer.<access-token>` subprotocol. The token is not put in the URL. The
existing Angular `RealtimeService` follows this contract; this prompt does
not add realtime business subscriptions.

## CORS

The Express application uses configured CORS origin and credential settings.
The frontend's bearer-token flow does not require cookie credentials.
Development-origin acceptance must use the isolated runtime configuration;
this change does not weaken backend CORS policy.

## Orders and POS

The POS catalog request is `GET /api/v1/menu-items` with server-side
`status=ACTIVE`, `isAvailable=true`, paging, and display-order sorting. The
selected restaurant is applied by the interceptor and backend context checks;
the request does not let the component substitute a different restaurant.
Outlet assignment is enforced by the catalog authorization middleware.

Authenticated Orders routes are:

- `GET /api/v1/orders` and `GET /api/v1/orders/{id}`
- `POST /api/v1/orders`
- `PATCH /api/v1/orders/{id}`
- `POST /api/v1/orders/{id}/place`
- `POST /api/v1/orders/{id}/confirm`
- `POST /api/v1/orders/{id}/cancel`
- `POST /api/v1/orders/{id}/status`
- `GET /api/v1/orders/{id}/status-history`

Orders requests use selected `X-Organization-Id`, `X-Workspace-Id`, and
`X-Restaurant-Id` headers; `X-Outlet-Id` is present when an outlet is selected.
The creation body repeats its required ownership IDs and must exactly match
those headers. The backend applies the selected restaurant/outlet scope to
list, detail, and mutation authorization. A resource outside the selected
context is not returned from the detail path.

Creation accepts the backend `CreateOrderRequest`: current tenant IDs,
`orderType`, `source=POS`, and item `menuItemId`/quantity/modifier inputs.
`Idempotency-Key` is an optional request header already supported by the
backend. Pricing and totals are absent from the trusted POS request and are
computed by the backend. Mutation responses return `{ data: <canonical
Order>, message? }`; list responses return `data` and pagination.

The backend capability family is `orders.READ`, `CREATE`, `UPDATE`, `PLACE`,
`CONFIRM`, `CANCEL`, and `STATUS`, evaluated at the selected resource scope.
POS additionally requires `menu-items.READ`. The client uses these backend
grants for navigation and action visibility only; the server authorizes every
operation.

Order status values are `DRAFT`, `PLACED`, `CONFIRMED`, `PREPARING`, `READY`,
`COMPLETED`, and `CANCELLED`. The server-supported transitions are:
`DRAFT→PLACED|CANCELLED`, `PLACED→CONFIRMED|CANCELLED`,
`CONFIRMED→PREPARING|CANCELLED`, `PREPARING→READY`, and `READY→COMPLETED`.
The dedicated place and confirm routes are used where available; other
non-cancel transitions use `/status`, and cancellation uses `/cancel`.

Realtime currently defines only `ORDER_PLACED` and
`ORDER_STATUS_CHANGED` on `operations.orders` and selected-outlet channels.
Order creation in `DRAFT` has no published event. The client refreshes from
HTTP after its own mutations and invalidates data on matching events from
other clients; it does not create a new realtime event contract.
