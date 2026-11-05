# Prompt 066-R - Navigation Capability Scope Closure

## 1. Final status

**COMPLETE**

Customer navigation remains available when an outlet is selected for users with the required restaurant-scoped Customer grant. Navigation and route requirements are evaluated against their declared capability scopes, without unioning grants across scopes or changing backend authorization.

## 2. Audit and implementation

- Confirmed the backend capability API already validates requested tenant scopes and applies only its existing ancestor-to-descendant grant inheritance. Outlet-only grants do not authorize restaurant-scoped requirements.
- Replaced the frontend's single-scope capability snapshot with responses cached by exact `(scopeType, scopeId)`, including stale-request invalidation and independent refresh/error state.
- Updated navigation and route guards to load and check each requirement at its declared scope. Customer authorization remains restaurant-scoped; outlet-scoped requirements remain outlet-scoped and multi-capability requirements retain AND semantics.
- Updated the shell to refresh navigation capabilities after context changes and to skip a requirement when its declared scope has no selected ID.
- Kept backend authorization rules unchanged; no evidence justified broadening or otherwise changing them.
- Recorded the audit and scope contract in [navigation-capability-scope-resolution.md](../architecture/navigation-capability-scope-resolution.md).

## 3. Verification

- Focused Angular authorization/shell tests passed, including scope isolation, restaurant/outlet switching, unavailable scope IDs, and permission revocation/restoration.
- Full Angular suite: **135 passed**.
- Full backend Jest suite: **244 passed**, with **166 opt-in tests skipped** in that run.
- Opt-in PostgreSQL auth/context runtime suite: **8/8 passed**, including restaurant-scoped Customer access, outlet-only denial, scope switching, and API-based revocation/restoration.
- Backend TypeScript build: **PASS**.
- Production PWA build: **PASS**, with existing bundle and component-style budget warnings.
- `git diff --check`: **PASS**.

## 4. Production-artifact browser acceptance

Tested the production PWA against the compiled API and disposable PostgreSQL database:

1. With a restaurant-authorized identity, selected outlets A1 and A2 and confirmed the Customer navigation remained visible; opening Customers loaded the API-backed list.
2. With an outlet-only identity, confirmed Customers was not authorized in navigation and a direct protected-route attempt redirected to `/forbidden`.
3. Revoked `customers.read.restaurant` through the role-permissions API (**200**); the restaurant capability response no longer contained Customer read access, and Customers disappeared from navigation with an outlet selected.
4. Restored the grant through the role-permissions API (**201**); the capability response again contained Customer read access, and a browser reload restored the Customer navigation link.
5. Verified sign-out returned to login.

Realtime was disabled in this local acceptance, so WebSocket attempts returned **503**; ordinary API operations used for acceptance completed. The Customer navigation declaration is present in more than one existing navigation group, so the sidebar displays duplicate Customer links; this pre-existing duplication does not affect scope evaluation or authorization.

## 5. Cleanup

- Stopped the verified local API process (PID 17324) and production static-client process (PID 4648); neither port 3000 nor 4200 remained in a listening state.
- Dropped the exact disposable database `restaurant_066r_scope_20261013` after confirming it had no active sessions; a follow-up catalog query verified it was absent.
- No backend permission or authorization policy was changed.

## 6. Closure

Prompt 066-R is closed. The restaurant-scoped Customer permission continues to work with an outlet selected, while an outlet-only assignment remains insufficient. No Prompt 067 work was started.
