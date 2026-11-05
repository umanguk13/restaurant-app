# Prompt 034D — Online Ordering Final Security & Multi-Tenant Runtime Verification

## Status

COMPLETE

All critical 034D security and multi-tenant runtime scenarios were verified through the real Express HTTP stack, Supertest, Sequelize, and PostgreSQL. The final runtime suite passed 11 tests against a clean scratch database.

## Environment

- PostgreSQL 18.6
- Host: localhost
- Port: 55432
- Scratch database: `restaurant_ordering_034d`
- Node: v24.19.0
- npm: 11.5.2
- Runtime flag: `ONLINE_ORDERING_RUNTIME=1`
- Scratch authentication: local trust only; no credentials committed

## Multi-Tenant Fixture

Tenant A:

- Organization A: `10000000-0000-4000-8000-000000000001`
- Workspace A: `10000000-0000-4000-8000-000000000002`
- Restaurant A: `10000000-0000-4000-8000-000000000003`
- Outlet A1: `10000000-0000-4000-8000-000000000004`
- Outlet A2: `10000000-0000-4000-8000-000000000018`

Tenant B:

- Organization B: `10000000-0000-4000-8000-000000000015`
- Workspace B: `10000000-0000-4000-8000-000000000016`
- Restaurant B: `10000000-0000-4000-8000-000000000017`
- Outlet B1: `10000000-0000-4000-8000-000000000019`

Restaurant B had a distinct menu and items `itemB1`/`itemB2`; A1/A2 and B1 had distinct channels/tables/sessions.

## Admin Authorization Matrix

| Scenario | Expected | Actual | Status |
|---|---:|---:|---|
| Missing token | 401 | 401 | PASS |
| Malformed bearer token | 401 | 401 | PASS |
| Invalid JWT | 401 | 401 | PASS |
| Expired JWT | 401 | 401 | PASS |
| Inactive user | repository-standard rejection | 403 at login | PASS |
| Authenticated user without capability | 403 | 403 | PASS |
| Valid capability, correct restaurant | success | 200/201 | PASS |
| User B accessing Restaurant A | 403 | 403 | PASS |
| User B mutating Restaurant A channel/table | 403 | 403 | PASS |
| User B creating under Restaurant A | 403 | 403 | PASS |
| Outlet A2-scoped permission accessing restaurant-scoped route | 403 | 403 | PASS |
| User B accessing Restaurant B | success | 200 | PASS |

The current Online Ordering admin route scope is restaurant-level. Outlet-level permission assignments are not applicable to these restaurant-scoped route capabilities; this behavior was verified rather than bypassed.

## Cross-Tenant Verification

- Organization isolation: User B could operate Restaurant B but could not read or mutate Restaurant A.
- Workspace isolation: User B's Restaurant B workspace did not authorize Restaurant A.
- Restaurant isolation: cross-restaurant channel/table reads and writes returned 403.
- Outlet isolation: an Outlet A2-scoped user could not access the restaurant-scoped A1 route; public sessions retained their own outlet context.
- Request values for organization/workspace/restaurant/outlet were never accepted as authorization overrides.

## Public Session Isolation

- Session A: Restaurant A / Outlet A1
- Session B: Restaurant A / Outlet A2
- Session C: Restaurant B / Outlet B1

All sessions were created through the real public HTTP route. Session tokens resolved only their own channel/table/restaurant context.

## Public Menu Isolation

Actual response-body assertions passed:

- Session A returned Restaurant A items and did not contain Restaurant B items.
- Session B did not contain Restaurant B items.
- Session C returned `itemB1` and `itemB2` and did not contain Restaurant A items.
- Manipulated `restaurantId` and `outletId` query values did not alter the response scope.

## Public Order Isolation

- Session A orders persisted with Restaurant A, Outlet A1, and Session A ownership.
- A Session A request containing Restaurant B, Outlet B1, and Restaurant B item values returned HTTP 400.
- Restaurant B order count remained unchanged after the malicious request.
- The Orders validator now explicitly rejects a Catalog item whose `restaurantId` differs from the order restaurant.

## Idempotency Authorization

Not applicable for admin replay: no authenticated Online Ordering admin mutation currently exposes idempotent command replay. Public order idempotency remains unauthenticated by design and was verified in Prompt 034C/034D with session namespacing.

## Session Token Security

- Invalid token: rejected.
- Expired token/session: menu and order rejected.
- Cross-session token substitution: only the token's own session context was returned.
- Cross-restaurant token use: Session C returned only Restaurant B data; Session A could not access B data.
- Raw session and QR tokens were absent from audit metadata/state diagnostics.

## Audit Verification

- Authorized channel/table actions persisted successful audit records with the authenticated actor and correct scope.
- Unauthorized cross-tenant mutations returned 403 and produced no misleading successful audit record for the protected Restaurant A resource.
- Final SQL diagnostic found zero audit payloads containing `sessionToken` or `qrToken`.

## Database Integrity

Final PostgreSQL diagnostics:

- Orders: 12
- Orphan order items: 0
- Orphan ordering sessions: 0
- Invalid order restaurant/outlet relationships: 0
- Duplicate order numbers: 0
- Duplicate active QR tokens: 0
- Raw-token audit leaks: 0
- All persisted orders were grouped under Restaurant A / Outlet A1 for the tested order flow.

## Tests

- Focused runtime: 1 suite, 11 tests passed
- Focused Orders regression: 1 suite, 7 tests passed
- Full backend: 45 suites passed, 3 skipped
- Full backend tests: 139 passed, 16 skipped
- Skipped suites: runtime-gated Online Ordering and existing PostgreSQL payment suites when the final non-runtime regression command ran without database variables

## Builds

- Backend typecheck: passed, `npx tsc -p server/tsconfig.json --noEmit`
- Backend build: passed, `npm run server:build`
- Client build: passed, `npm run build:client`
- Existing client bundle-budget warnings remain non-blocking.

## Defects Found

### DEFECT 1

Symptom: public order requests could submit a menu item from another restaurant if the item otherwise passed status/availability checks.

Root Cause: Orders catalog validation did not compare the Catalog item's `restaurantId` with the order's restaurant.

Fix: Added restaurant ownership validation to the existing Orders item-validation path.

Verification: Orders unit suite passed; Session A to Restaurant B item injection returned HTTP 400 and persisted no Restaurant B order.

## Remaining Limitations

None for the critical 034D acceptance criteria. The existing runtime suite remains explicitly gated and requires a configured scratch PostgreSQL environment; the scratch cluster used for this run is temporary and must not be treated as production infrastructure.

## Final Assessment

COMPLETE
