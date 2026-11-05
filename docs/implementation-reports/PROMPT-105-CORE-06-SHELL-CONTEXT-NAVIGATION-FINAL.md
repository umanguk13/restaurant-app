# Prompt 105 — DineMitra Core-06 Application Shell & Context Navigation

## 1. Final implementation status

**PARTIALLY_IMPLEMENTED**

The shared shell now restores only previously selected scopes confirmed by the authenticated context-options response, ignores stale context-transition completions, displays context-aware breadcrumbs and document titles, labels restaurant-wide versus outlet context, and renders an authenticated not-found page. The dashboard context strip now uses authorized hierarchy names instead of the legacy mock context and internal IDs.

CORE-06 remains partial. The current authentication/context contract supports one organization per authenticated identity, so organization switching is not available and was not invented in the client. Online ordering still uses a separate legacy in-memory context path. Current PostgreSQL and authenticated-browser acceptance were not run.

## 2. Initial repository state and preservation

- Branch: `main`.
- Revision: `c71413f7644e1110b88be69b92ea6415c8b63a53`.
- Staging area: empty.
- Initial worktree: 25 modified tracked paths and extensive untracked work, including client/server features, configuration, scripts, documentation, `.tmp/`, and `.vs/`. The pre-existing worktree was read and retained; it was not treated as a clean baseline.
- The user authorized this execution as a standalone Prompt 105 outside Batch 01 through the clarification-form selection on 2026-11-04. This does not approve or consume Batch 01 slot 09.
- No reset, clean, stash, discard, stage, commit, or push was performed.
- Production build output was written to the existing ignored `dist/client` directory. Its prior ignored contents were not inventoried separately.

## 3. Initial capability matrix

Statuses describe the implementation before this prompt's changes. Historical report results are provenance, not acceptance rerun here.

| Capability | Initial status | Evidence and gap |
|---|---|---|
| Authenticated application shell | `PARTIALLY_IMPLEMENTED` | Shared header, sidebar, profile menu, route outlet, location selectors, and responsive CSS existed. Breadcrumbs and shell-level page titles were absent; search/notification controls navigated to Dashboard rather than an implemented surface. |
| Organization/workspace/restaurant/outlet selection | `PARTIALLY_IMPLEMENTED` | `TenantContextOptionsService` loaded authorized context options and `TenantContextService` checked parent-child relationships. The organization was fixed from `/auth/me`; there was no organization selector. |
| Context switching and dependent data | `PARTIALLY_IMPLEMENTED` | Parent selections cleared children, capability state was invalidated, and multiple modules observed context changes. `ApplicationContextService` did not fence concurrent transition completions with a transition generation. |
| Context persistence and restoration | `MISSING` in the active shell flow | `TenantContextService` was in-memory. The separate `RestaurantContextService` persisted mock labels, not backend-authorized scope IDs; `AuthService` removed that legacy storage key. |
| Authentication, module permissions, and direct routes | `PARTIALLY_IMPLEMENTED` | Auth and application-context guards, centralized navigation capability declarations, and backend capability loading existed. The top-level unknown-route fallback redirected to the dashboard rather than showing not-found. |
| Breadcrumbs, titles, and deep links | `PARTIALLY_IMPLEMENTED` | `authGuard` preserved a safe relative `returnUrl`, and the login flow restored it. No shell breadcrumb or contextual document title existed. |
| Backend tenant context contract | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | `GET /auth/context-options` derives active scopes from the authenticated identity and returns authorized descendants; server integration tests exist. No PostgreSQL or browser run was performed for this prompt. The contract returns the authenticated identity's single organization. |
| Cross-module context integration | `PARTIALLY_IMPLEMENTED` | Many operational features already cleared/reloaded data on context changes. The Dashboard still displayed legacy mock context values; Online Ordering used its own in-memory service and URL-derived context rather than the shared tenant service. |
| Empty/error and responsive states | `PARTIALLY_IMPLEMENTED` | Shell initialization and context errors had recovery paths, and responsive sidebar CSS existed. Per-level empty messaging was incomplete, and responsive behavior had no current browser evidence. |

## 4. Existing functionality reused

No competing context or authorization service was added. The work reuses:

- `AuthService` for authentication, refresh, session restoration, and logout.
- `TenantContextService` and `TenantContextOptionsService` for the hierarchy and backend-authorized options.
- `ApplicationContextService` for context transitions, capability refresh, and realtime lifecycle.
- `CapabilityService`, `NavigationService`, `authGuard`, `applicationContextGuard`, and `capabilityGuard` for permission-aware visibility and direct-route checks.
- The shared HTTP interceptor and existing `/auth/context-options` and `/auth/capabilities` contracts.
- Existing module-level context-change handling in restaurant/outlet administration, Catalog, POS, Orders, Kitchen, Inventory, Procurement, Customers, Payments, Reporting, and Settings.

No backend route, authorization rule, API payload, database schema, or migration was changed.

## 5. Application shell changes

- Added hierarchy/module breadcrumbs and document titles derived from authorized labels and the active route.
- Removed raw ID fallback from the shell's context label.
- Added clear empty-state text for missing workspaces/restaurants, plus an explicit restaurant-wide/outlet context label.
- Surfaced context restoration and browser-storage notices in the shell.
- Added an authenticated child-route not-found page with a Dashboard recovery link instead of relying on the root redirect for unknown paths.
- Kept the existing Angular/CUBA-inspired structure and responsive sidebar. No new UI library or CUBA theme-completion claim is made.
- Corrected the Dashboard context strip to show Organization → Workspace → Restaurant → Outlet names from `TenantContextService`; mock KPI values remain outside this prompt's scope.

## 6. Context hierarchy and switching behavior

The existing `/auth/context-options` endpoint remains authoritative for available choices. The client continues to validate each hierarchy level and parent-child ownership before selection. Parent changes clear dependent levels, refresh authorized options/capabilities, and re-run the current route only after a successful transition.

`ApplicationContextService` now assigns a generation to each initialization/context transition. An older success or failure cannot set readiness or reconnect realtime after a newer transition has started.

The existing backend contract binds the authenticated identity to one organization. It does not expose a multi-organization list or organization-switch operation; the shell therefore displays the authorized organization but does not offer organization switching. This is a contract gap, not a reason to trust client-supplied organization IDs.

## 7. Context persistence and session restoration

The active tenant service now stores only hierarchy IDs and a format version in tab-scoped `sessionStorage`. On refresh, those IDs remain pending until the current authenticated user's backend context-options have been validated. Only IDs present in that returned hierarchy are restored; invalid descendants are cleared and explained to the user. The server continues to authorize each API request independently.

Logout clears the stored selection. If browser storage cannot be read, written, or cleared, the shell reports the limitation instead of silently claiming persistence. No credentials, profile data, or permission grants are stored with the selected context.

## 8. Route guards and permission-aware navigation

Existing authentication and guest guards remain in place. The authenticated shell's child guard initializes context and resolves each route against centralized navigation capability metadata; direct URL access therefore uses the same capability requirements as sidebar visibility. Explicit route guards remain for the existing declared routes, and the backend remains the authorization boundary.

Deep-link restoration continues through the existing safe-relative `returnUrl` flow. Unknown authenticated child paths now resolve to the not-found component. Restaurant-wide routes continue to use their declared restaurant scope; outlet-required features retain their outlet requirements.

## 9. Breadcrumb and deep-link behavior

Breadcrumbs display available context names followed by the active module label; they do not expose internal IDs. The document title follows the active module. Breadcrumbs are descriptive rather than an alternate context-selection mechanism; the existing selectors remain the explicit context-switch controls.

The login flow's return URL is constrained to a single-slash relative URL and is preserved through the existing auth guard. Automated tests exercised guard/route-related behavior, but a full refresh/deep-link flow was not run in an authenticated browser.

## 10. Module integration results

| Module | Status | Result and boundary |
|---|---|---|
| Dashboard | `PARTIALLY_IMPLEMENTED` | Context labels now come from authorized hierarchy options and are tested. KPI values/export remain static and are not claimed as integrated business data. |
| Restaurant/outlet administration | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing component observes context changes and central navigation requirements. No new runtime/browser acceptance was run; Prompt 100 browser results are historical. |
| Catalog | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing context-change handler clears/reloads catalog state. No Catalog redesign was made. |
| POS | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing reactive context handling clears scoped state and fences pending order responses; selected POS regression spec passed. |
| Orders | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing context handler clears list/detail/KOT state and reloads; added a focused outlet-switch reload regression. |
| Kitchen/KOT | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing outlet-bound service and component clear data/pending actions on scope changes; selected regression spec passed. |
| Inventory | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing context-generation handling ignores prior-scope responses; selected inventory regression spec passed. |
| Procurement | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing context effect clears and reloads workspace data; added a focused outlet-switch regression. |
| Customers | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing component clears scoped state and reloads capabilities on context change. No dedicated current Prompt 105 runtime/browser run. |
| Payments | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing context-change handler clears and reloads payment data. No dedicated current Prompt 105 runtime/browser run. |
| Reporting/Analytics | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing context-change handler clears scope data and reloads report definitions/KPIs. No dedicated current Prompt 105 runtime/browser run. |
| Settings | `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | Existing context-change handler reloads settings for the resolved scope. No dedicated current Prompt 105 runtime/browser run. |
| Online Ordering | `PARTIALLY_IMPLEMENTED` | The current component constructs a separate in-memory ordering service and derives context from URL/default values; it is not integrated with the shared tenant-context service. No business-module rewrite was made. |

The module statuses above are not equivalent to PostgreSQL persistence, tenant-isolation, or authenticated-browser acceptance.

## 11. Backend/API changes

None. Existing Express authorization middleware and context-options/capability APIs were retained. Documentation now states that the current authenticated identity and context-options response support one organization only; a multi-organization selector requires an explicit identity/context API change.

## 12. Angular files changed by this prompt

- `client/src/app/app.routes.ts`
- `client/src/app/core/services/application-context.service.ts`
- `client/src/app/core/services/application-context.service.spec.ts`
- `client/src/app/core/services/tenant-context.service.ts`
- `client/src/app/core/services/tenant-context.service.spec.ts`
- `client/src/app/features/dashboard/dashboard-restaurant.component.ts`
- `client/src/app/features/dashboard/dashboard-restaurant.component.spec.ts`
- `client/src/app/features/orders/orders.component.spec.ts`
- `client/src/app/features/procurement/procurement-crud.component.spec.ts`
- `client/src/app/features/shell/shell.component.ts`
- `client/src/app/features/shell/shell.component.html`
- `client/src/app/features/shell/shell.component.spec.ts`
- `client/src/app/shared/not-found/not-found.component.ts`
- `client/src/app/shared/not-found/not-found.component.spec.ts`
- `client/src/styles.css`

These are Prompt 105 changes layered onto the pre-existing dirty worktree described in section 2.

Related documentation updated: `docs/architecture/angular-authentication-flow.md`, `docs/architecture/frontend-backend-api-contract.md`, `docs/restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md`, and `docs/ai-workflow/BATCH-TRACKER.md`.

## 13. Database changes

None. No migrations, fixtures, or database connections were run.

## 14. Security and tenant-isolation decisions

- Browser-stored IDs are convenience state only and are applied only after validation against fresh backend-authorized options.
- No organization selector or client-side organization switch was added because the authenticated identity/context API supports one organization.
- Capability declarations and backend authorization were not weakened or duplicated.
- Existing API context headers remain request context, never authorization evidence.
- Stale transitions cannot restore an older context's readiness/realtime state.
- The Dashboard no longer renders mock context labels or internal IDs; its hardcoded business metrics remain explicitly outside this scope.

## 15. Exact tests and build commands

Environment: Windows 10, Node.js `v24.22.1`, npm `11.5.2`, Chrome Headless `156.0.0.0`.

1. **Angular unit/component tests (final run):**

   ```powershell
   npx ng test infra-erp --watch=false --browsers=ChromeHeadless --include=client/src/app/core/services/tenant-context.service.spec.ts --include=client/src/app/core/services/application-context.service.spec.ts --include=client/src/app/core/services/tenant-context-options.service.spec.ts --include=client/src/app/core/services/navigation.service.spec.ts --include=client/src/app/core/guards/application-context.guard.spec.ts --include=client/src/app/core/guards/capability.guard.spec.ts --include=client/src/app/core/guards/auth.guard.spec.ts --include=client/src/app/features/shell/shell.component.spec.ts --include=client/src/app/features/dashboard/dashboard-restaurant.component.spec.ts --include=client/src/app/shared/not-found/not-found.component.spec.ts --include=client/src/app/features/inventory/inventory-item-management.component.spec.ts --include=client/src/app/features/procurement/procurement-crud.component.spec.ts --include=client/src/app/features/pos/pos.component.spec.ts --include=client/src/app/features/orders/orders.component.spec.ts --include=client/src/app/features/kitchen/kitchen.component.spec.ts
   ```

   Exit `0`; **86 success, 0 failed**. These are Angular unit/component tests, including mocked HTTP tests; they are not API integration or authenticated-browser acceptance.

2. **Production Angular client build:**

   ```powershell
   npm run build:client
   ```

   Exit `0`. Existing size-budget warnings remain: initial bundle `924.41 kB` versus `500 kB` (excess `424.41 kB`); Inventory `5.62 kB`, Orders `5.07 kB`, Online Ordering `5.22 kB`, and POS `5.27 kB` component styles versus `5 kB`. The shell stylesheet no longer exceeds its component-style budget.

3. **Whitespace check:**

   ```powershell
   git diff --check
   ```

   Exit `0`; no whitespace errors. Git printed line-ending normalization warnings for pre-existing modified files `client/src/app/app.component.ts`, `client/src/app/app.config.ts`, and `client/src/index.html`.

The first test attempt exited `1` on compile errors in the new service/test fixture; after correction, an intermediate run had one Jasmine registration failure from a misplaced test block. Both were corrected. The final run above passed all 86 selected tests.

No backend build/test was run because no backend source changed.

## 16. PostgreSQL/runtime/browser acceptance

- PostgreSQL migration/runtime/integration acceptance: **NOT RUN**.
- Authenticated browser acceptance: **NOT RUN**.
- Responsive manual/browser acceptance: **NOT RUN**.
- Manual acceptance: **NOT RUN**.

No shared, fallback, or production database was accessed.

## 17. Known limitations and blockers

- Multi-organization switching is unsupported by the current `/auth/me` and `/auth/context-options` contract.
- Online Ordering remains outside the shared context service and has not been redesigned.
- Dashboard KPI/export behavior remains static.
- Browser-level validation of selector switching, denied routes, deep-link refresh, and responsive navigation remains outstanding.
- PostgreSQL authorization/isolation and module persistence require a separately approved disposable target.
- The broader application has pre-existing incomplete modules and acceptance gaps; this prompt does not claim their completion.

## 18. CORE-06 status and stop condition

**CORE-06: PARTIALLY_IMPLEMENTED.** The shared shell/context gaps addressed here have source and focused Angular test/build evidence, but the single-organization contract gap and missing runtime/browser acceptance remain. The implementation report and roadmap reflect those limits; Batch 01 remains unapproved, and its provisional Prompt 105 slot remains unconsumed.

Stopped after Prompt 105. Prompt 106 and other capabilities were not started; nothing was staged, committed, or pushed.
