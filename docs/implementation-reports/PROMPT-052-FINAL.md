# Prompt 052 — Angular Shell Context Integration

## Status: COMPLETE — live realtime handshake and context runtime closure verified in Prompt 052-R

The authentication, authorized tenant context, capabilities, and realtime
foundation are connected to the Angular shell. This change adds no new
business-domain features.

## Delivered

- Added authenticated `GET /auth/context-options`, deriving available
  organization/workspace/restaurant/outlet choices from backend-authorized
  assignments and active hierarchy descendants.
- Coordinated authorized context options, capability loading, context
  transitions, retryable error state, route reevaluation, and realtime
  lifecycle through the application-context service.
- Integrated workspace, restaurant, and outlet selectors into the shell.
  Selected options remain visibly selected after asynchronous option loading.
- Filtered shell navigation and protected routes using backend-provided
  capabilities; denied direct navigation fails closed.
- Fixed capability-driven navigation reactivity so it updates when grants
  arrive asynchronously for a selected outlet.
- Documented the context lifecycle and API contract in
  [the Angular authentication flow](docs/architecture/angular-authentication-flow.md)
  and [the frontend/backend API contract](docs/architecture/frontend-backend-api-contract.md).

## Verification

| Check | Result |
| --- | --- |
| Angular unit tests | Passed: 36/36 in Chrome Headless, including outlet grant reactivity, route guards, context transitions, and realtime coordinator behavior |
| Angular production build | Passed; existing bundle and component-style budget warnings remain |
| Backend TypeScript build | Passed |
| Backend Jest baseline | Passed: 73 suites / 205 tests; environment-gated cases were skipped |
| PostgreSQL context runtime matrix | Passed: 14/14 tests against an isolated database |
| Browser acceptance, mocks disabled | Authenticated dashboard showed only Dashboard, Orders, and Reports; outlet selection stayed selected and retained allowed links; `/inventory` redirected to `/forbidden`; logout returned HTTP 200 and navigated to `/login` |
| Live WebSocket handshake | Closed by Prompt 052-R: browser observed HTTP 101 and negotiated `restaurant-realtime.v1`; backend logged authenticated outlet connection |

The follow-up verification, including reconnect/logout behavior and gateway
scope-admission hardening, is recorded in
[PROMPT-052-R-FINAL.md](PROMPT-052-R-FINAL.md).
