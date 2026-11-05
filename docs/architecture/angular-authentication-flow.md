# Angular Authentication Flow

This describes the Angular auth/API foundation in relation to the backend
contract documented in
[frontend-backend-api-contract.md](./frontend-backend-api-contract.md).

## Prompt 052 baseline architecture (pre-change inspection)

The application has one `AuthService` for login, `/auth/me`, token refresh,
logout, and current-user state. One `TenantContextService` stores organization,
workspace, restaurant, and outlet identifiers, validates selections against
loaded option arrays, clears descendants when parents change, and emits a
context-change stream. One `TenantContextOptionsService` calls the protected
workspace/restaurant/outlet list routes. The HTTP interceptor replaces
caller-supplied bearer and tenant headers with auth and tenant service state.
`CapabilityService` loads scope-bound grants from `/auth/capabilities`, keeps
them in memory with a short cache, and invalidates them on context changes.
`capabilityGuard` waits for that load and denies on failure.

The existing shell renders a context header and a static navigation tree. It
loads options after shell construction; selection event handlers load child
options independently, but they do not await capability refresh. Context
selectors and requests have no shared initial-readiness state yet. The current
route table contains application feature pages, but most do not declare
capability requirements. The realtime service speaks the established
`restaurant-realtime.v1` bearer subprotocol and reacts to auth session changes;
it does not currently bind a selected tenant context to connection lifecycle.
Prompt 052 integrates these existing services rather than adding parallel
auth, context, or capability stores.

## Application context lifecycle

After authentication, `ApplicationContextService` gates child routes while the
client loads the authenticated user's `/auth/context-options` and then
`/auth/capabilities` for the selected hierarchy level. The shell holds its
child outlet until both succeed. An options/API failure is surfaced in a
retryable context-error view; a capability failure denies feature navigation.
An authenticated user with no effective assignment receives no tenant options
and cannot enter the protected shell.

The authenticated shell centralizes the header, authorized location selectors,
permission-aware sidebar, breadcrumbs, and routed content. Navigation metadata
declares each module's minimum context level and capability scope; the same
metadata feeds sidebar visibility and the child-route guard. The document title
tracks the active module. Unknown authenticated routes render a not-found page
inside the shell rather than silently redirecting to the dashboard. The sidebar
adapts to narrow viewports; browser acceptance remains necessary to verify the
responsive experience.

`GET /auth/context-options` derives assignment scopes through the shared
authorization service, expands only active descendants of those scopes, and
returns the organization's hierarchy. An organization/workspace/restaurant
assignment includes its eligible descendant options; a narrow assignment
does not expose sibling locations. These options guide selection, but every
backend operation continues to authorize independently. If an authenticated
identity has no effective context, the backend returns an empty hierarchy and
the client treats it as an authorization denial (`/forbidden`), not as a
service/network failure.

Workspace, restaurant, and outlet changes are serialized by the shell flow:
the prior realtime connection is closed, authorized options are refreshed,
capabilities are reloaded for the resulting context, and only then does the
shell re-run the current route. The shell navigation filters route links by
the backend capability list and minimum context level. `capabilityGuard` uses
the same central route requirements to protect direct route navigation.
Navigation and guards are not authorization boundaries for backend data.

Realtime connects only after successful context and capability initialization
when a restaurant is selected and at least one effective capability exists.
The existing realtime service disconnects on authentication-session changes;
context transitions and failed initialization also disconnect it. Restaurant
and outlet IDs remain connection scope only and the access token remains in
the supported WebSocket subprotocol.

## Configuration and HTTP

The app reads a typed, frontend-safe environment object. Development defaults
to `http://localhost:3000/api/v1`, API mocks are disabled, and development API
diagnostics are enabled. Production requires runtime `apiBaseUrl` configuration
and rejects non-HTTPS API URLs. Do not put credentials or secrets in runtime
configuration.

`authInterceptor` only modifies URLs below the configured API root. It adds a
correlation ID, removes caller-supplied authorization/context values, then
applies the in-memory bearer token and selected backend-derived context for
protected calls. The known public auth, health, and public-ordering routes are
sent without auth/context headers.

## Login and token/session state

The existing login form validates email/password, calls `POST /auth/login`,
accepts the backend's token response, then calls `GET /auth/me`. A successful
`/me` response becomes the sole current-user state and initializes only the
organization ID present in that backend response.

The access token remains in memory. Because this backend returns refresh
tokens in JSON rather than an HttpOnly cookie, Angular stores only the rotating
refresh token in tab-scoped `sessionStorage`; it is not stored in localStorage.
No token is logged or added to a URL. If session storage is unavailable, auth
does not silently switch to a less secure persistence mechanism.

The single auth service owns `loading`, `anonymous`, `authenticating`,
`authenticated`, `refreshing`, `logging-out`, and `authentication-error`
states. UI components do not read browser storage directly.

## Refresh, 401, and 403

Protected requests receive the current bearer token. A `401` for a protected
API request:

1. Reuses the current token if another request already refreshed it.
2. Otherwise joins or starts the auth service's single in-flight refresh
   request.
3. Retries the original request once with the rotated access token.
4. Clears auth/context and redirects to login if refresh or the single retry
   fails.

Login, refresh, public routes, explicit no-refresh requests, and already retried
requests cannot start another refresh. A `403` is normalized and left to the
feature/permission-denied UI; it does not trigger refresh or a login redirect.
Concurrent refresh failure cleanup and redirect are idempotent.

## Logout and route guards

Logout calls `POST /auth/logout` while the access token is available and clears
local auth, user, context, and capability state in `finalize`, even if the
backend reports that the session is already invalid. Shell and profile logout
then navigate to `/login`.

The auth guard waits for session initialization. Anonymous users are redirected
to login with a safe relative `returnUrl`. The guest guard redirects an
already-authenticated user to the dashboard.

The capability guard is UX-only. The navigation model declares the capability
needed by each feature route, and the guard requires a matching effective
grant returned by the backend `/auth/capabilities` endpoint. The client never
uses those route requirements as grants. Every API remains protected by
backend authorization regardless of Angular route or navigation state.

## Tenant context

Tenant context stores organization, workspace, restaurant, and outlet IDs.
Organization is initialized from `/auth/me`; workspace/restaurant/outlet
choices must come from backend-authorized context options and must match the selected
parent hierarchy. No mock restaurant/outlet IDs are sent by this foundation.
Changing a parent clears child selections. The context version and change
stream support later cache invalidation and request cancellation.

The active tenant service persists only the selected organization/workspace/
restaurant/outlet IDs in tab-scoped `sessionStorage` (not access credentials or
personal profile data). On refresh, saved child IDs remain pending until the
authenticated `/auth/context-options` response arrives; the service restores
only IDs present in that active hierarchy and clears invalid descendants.
Logout clears the saved selection. These IDs are convenience state only: the
backend remains authoritative, and every protected API independently validates
the requested context. If browser storage is unavailable or a saved location
is no longer authorized, the shell displays a notice and continues from a
valid authorized selection.

The current auth/session contract is bound to the single organization ID in
`/auth/me`; `/auth/context-options` returns that organization and its assigned
descendants. The UI therefore displays the authorized organization but does
not offer organization switching. Supporting users assigned across multiple
organizations requires an explicit authentication/context API contract change,
not client-side organization selection or trust in a caller-supplied ID.

Each application-context transition receives a generation. Older transition
responses cannot mark a newer selection ready or reconnect realtime after a
later selection has started. Capability loads also validate their requested
scope against the current hierarchy and discard results from stale generations.

The current `/auth/me` response does not identify available workspace,
restaurant, or outlet options. The shell loads those through the protected
`/auth/context-options` endpoint and surfaces authorization/network errors
instead of substituting mock data. Client selection is not authorization; the
backend must enforce tenant scope for every request, including manually
altered headers.

## Errors, correlation, loading, and cancellation

`ApiError` preserves status, backend code/message, details, request ID, and
correlation ID. User-facing status mapping avoids stack traces and database
details. Errors are returned to the calling feature instead of producing a
global toast for every request.

`ApiRequestState<T>` provides local `idle`, `loading`, `success`, and `error`
state and rethrows failures. Standard RxJS subscription teardown cancels
unobserved reads where callers unsubscribe; this foundation does not cancel
critical mutation requests on context change.

Development diagnostics record method, route path, status, duration, and
correlation ID. Query strings, authorization headers, tokens, passwords,
cookies, and request bodies are never included.

## PWA and realtime

The Angular service worker caches only static application assets. It has no
data group for `/api/**`, so login, refresh, current-user, and other private
responses are not cached. In production, ensure runtime API configuration is
loaded before bootstrapping Angular.

The existing `RealtimeService` uses the access token in the backend-supported
WebSocket subprotocol, and reconnects when the auth session changes. The
application-context coordinator now gates its connection on successful
context/capability loading and the selected restaurant/outlet. No
business-domain realtime event integration is part of this foundation.

## Prompt 052 acceptance evidence

The shell/context flow and WebSocket transport were exercised with API mocks
disabled against an isolated PostgreSQL runtime. Browser network instrumentation
observed successful HTTP 101 upgrades, with the server selecting
`restaurant-realtime.v1` after the client offered that protocol and the
existing bearer-token subprotocol. Backend logs recorded both
`WEBSOCKET_CONNECTED` and `WEBSOCKET_AUTHENTICATED` for the fixture user and
the selected outlet. No token was present in the URL or observed in logs.

The backend now also requires an effective assignment covering the requested
restaurant/outlet before accepting the opening handshake. The realtime
PostgreSQL matrix verifies that an unassigned user and an outlet-scoped user
requesting a sibling outlet are rejected before upgrade. The browser verified
capability refresh before the outlet handshake, socket replacement between
authorized outlets, rejection of a forced invalid selector value, recovery
after an offline/online transition on the same outlet, and socket closure on
logout. See [PROMPT-052-R-FINAL.md](../../PROMPT-052-R-FINAL.md) for full
acceptance evidence.

## POS and Orders context

The POS and Orders routes use the same capability-aware navigation and child
route guard. POS requires backend `orders.CREATE` and `menu-items.READ`; Orders
requires `orders.READ`. Checks are evaluated at the effective selected scope,
so restaurant grants can cover outlet operations while outlet-only grants do
not expose restaurant-wide data.

The Orders feature obtains catalog data through the existing API client and
constructs creation context inside its Orders service from
`TenantContextService`. Components supply menu-item IDs, quantities, and order
type, never tenant headers or authoritative prices/totals. Each request
continues through the shared interceptor and backend authorization. The
backend rejects a create body whose tenant hierarchy does not match selected
context headers, scopes lists to the selected restaurant/outlet, and returns
not-found for detail requests outside that context.

Context changes clear POS cart/catalog and Orders list/detail state before
reloading. The Orders view listens to the existing `ORDER_PLACED` and
`ORDER_STATUS_CHANGED` events on the selected outlet channel (or restaurant
channel when no outlet is selected), ignores events for another context, and
refreshes canonical API data. Failed order creation leaves the cart intact;
successful creation clears it only after receiving the canonical backend
order. Server pricing, totals, and lifecycle transitions remain authoritative.
