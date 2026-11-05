# Prompt 052-R — Realtime Handshake & Context Runtime Closure

## Status: COMPLETE

The browser established authenticated WebSocket connections against the
current backend and isolated PostgreSQL fixture. Authorized context switches,
unauthorized scope rejection, reconnect, and logout were verified. No
business-domain functionality was added.

## 1. Runtime environment

- Angular production build served at `http://127.0.0.1:4200`.
- Runtime API configuration pointed to the current-source backend at
  `http://127.0.0.1:53051/api/v1`, with API mocks disabled.
- Browser login and realtime traffic used the synthetic runtime fixture.
- The browser-backed API used the isolated `restaurant_p052_context`
  PostgreSQL database. PostgreSQL integration acceptance also ran against a
  separately created and migrated isolated database,
  `restaurant_p052r_final`; no shared or production database was used.
- API readiness reported PostgreSQL connected and Redis disabled. Redis was
  not required by the exercised realtime gateway configuration.

## 2. Realtime architecture inspected

The existing Angular `RealtimeService` opens the API `/realtime` WebSocket,
offering the established `restaurant-realtime.v1` protocol and the current
access token through the existing bearer subprotocol. Restaurant and outlet
identifiers are connection-scope query parameters; the token is not placed in
the URL. `ApplicationContextService` gates connection on authorized options
and capability loading, closes the prior connection during context changes,
and reconnects only for the resulting context. The backend validates the
access token/session, tenant hierarchy, and effective assignment before
accepting the upgrade. Channel subscriptions continue to be authorized
independently.

Runtime verification exposed that the gateway previously allowed a user with
no effective context assignment to complete the opening handshake, even
though later subscription checks denied access. The gateway now uses the
shared authorization service's effective assigned-scope calculation to deny
unassigned and out-of-scope handshakes before upgrade.

## 3. Handshake evidence

Chrome DevTools Protocol network events from the real browser recorded:

- Client handshake request to `/api/v1/realtime` with the authorized
  restaurant/outlet context.
- Client offered `restaurant-realtime.v1` and the bearer authentication
  subprotocol. The captured report contains no bearer value.
- Server response status **101 Switching Protocols**.
- Server-selected subprotocol **`restaurant-realtime.v1`**.
- Backend `WEBSOCKET_CONNECTED` and `WEBSOCKET_AUTHENTICATED` log events for
  the authenticated runtime fixture user and outlet. No token value was
  present in those log events.

For the selected `Runtime Outlet A2`, the browser observed a successful
`GET /auth/capabilities` response for scope type `OUTLET` and the outlet ID
before the corresponding WebSocket opening handshake.

## 4. Authentication evidence

Real login succeeded and the server authenticated the WebSocket session for
the logged-in runtime user. The browser confirmed that the client offered its
existing bearer protocol and that the server accepted the realtime protocol.
The access token remained in the existing in-memory auth service; its value
was not captured in this report.

## 5. Selected context evidence

The authorized context was Runtime Organization → Runtime Workspace →
Runtime Restaurant → Runtime Outlet A2. The successful WebSocket URL carried
the restaurant and outlet identifiers, while the opening-handshake
authorization protocol carried the bearer credential. No token query
parameter or token value appeared in the URL.

## 6. Context transition evidence

The browser switched from authorized Runtime Outlet A2 to the other
authorized runtime outlet. The previous socket closed; capability loading
completed for the new context; then a new HTTP 101 handshake completed with
the new outlet ID. Backend connection/disconnection logs corroborated both
outlet scopes. The old outlet was not left connected.

## 7. Unauthorized-context result

- The browser forcibly inserted an outlet option not returned by authorized
  context options. The selection failed with the tenant service's
  backend-option validation error, the prior socket closed, and no WebSocket
  request was made for that value.
- The PostgreSQL realtime runtime test verified that an unassigned user is
  rejected with HTTP 403 before upgrade.
- The same runtime test verified that a user assigned to one outlet cannot
  complete a handshake for a sibling outlet in the same restaurant; that
  request is rejected with HTTP 403.
- The assigned outlet and restaurant-scope controls continued to connect.

## 8. Logout/disconnect result

Logout returned HTTP 200. The active outlet socket closed, Angular navigated
to `/login`, and both `localStorage` and `sessionStorage` were empty after
logout. No protected realtime connection remained active.

## 9. Test results

| Check | Result |
| --- | --- |
| Angular unit tests | Passed: 36/36 in Chrome Headless |
| Backend Jest baseline | Passed: 73 suites / 205 tests; 18 environment-gated suites and 107 tests skipped by the default baseline |
| PostgreSQL runtime matrix | Passed: 15/15 across online-ordering/context and realtime WebSocket runtime suites on a fresh isolated database |
| Realtime scope-admission regression | Passed in the PostgreSQL runtime matrix: unassigned and sibling-outlet requests rejected before upgrade |
| Client reconnect regression | Covered by unit test; browser offline/online acceptance also passed after correcting the close code |

## 10. Build results

- Angular production build passed.
- Backend TypeScript build passed.

## 11. PostgreSQL runtime result

Migrations and both runtime integration suites ran against the fresh isolated
`restaurant_p052r_final` database. The final matrix completed with two suites
and 15 tests passed, including live server-side WebSocket upgrade,
authentication, outlet scoping, unauthorized rejection, delivery, reconnect,
and cleanup assertions.

## 12. Browser acceptance result

With mocks disabled, the browser completed real login, loaded authorized
context options, displayed only Dashboard, Orders, and Reports, selected an
authorized outlet, and established authenticated WebSocket handshakes. It
switched outlets with disconnect-before-reconnect behavior, rejected a forced
invalid context, reloaded and reconnected, survived a temporary offline/online
transition on the same authorized outlet, and logged out with the socket
closed.

## 13. Security verification

- No token was present in any observed WebSocket URL or query parameter.
- The offered bearer protocol was confirmed without capturing or printing its
  value; the server logged authenticated connection events without tokens.
- No bearer/JWT pattern was found in the captured API runtime logs, and no
  token was observed in browser console output.
- `localStorage` contained no auth data. During the authenticated session the
  existing refresh token was held only in tab-scoped `sessionStorage`; logout
  cleared it. The access token remained in memory.
- The gateway now rejects a handshake unless the requested scope is covered
  by an effective backend assignment.
- Outlet changes closed the previous connection; logout closed the active
  connection.

## 14. Known warnings

- The Angular initial bundle is approximately 813.41 kB, exceeding the
  existing 500 kB warning budget.
- Existing style warnings remain for online ordering (5.22 kB against 5 kB)
  and POS (5.07 kB against 5 kB).
- A generic browser resource returned HTTP 504 during acceptance; its URL was
  not surfaced by the browser harness. It did not affect API, WebSocket, or
  page behavior; no page exceptions or invalid-close-code errors were
  observed.
- Redis was disabled in this isolated runtime and was not needed for the
  WebSocket handshake path.

## 15. Blockers and risks

No Prompt 052-R acceptance blockers remain. The gateway's new admission check
prevents an authenticated socket from being established for an unassigned or
out-of-scope restaurant/outlet, while subscription authorization remains in
place. The existing bundle and component-style budget warnings are unchanged.

## 16. Prompt 053 readiness

Prompt 052-R acceptance criteria are satisfied. Prompt 053 may proceed. No
Prompt 053 work was started as part of this task.
