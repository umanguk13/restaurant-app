# Prompt 001 - Restaurant Platform Repository and Existing Angular UI Audit

**Audit status:** Complete
**Change policy:** Read-only audit. No destructive changes, backend architecture, Module Federation, or MFE conversion performed.
**Repository state audited:** Original single-application Angular repository with the active Angular project configured under `client/src`.

## Result Log

**Status:** Completed

**Completed:**
- Performed a repository-wide read-only audit of the Angular app and product structure.
- Confirmed the active Angular app is under `client/src` with Angular 21.x dependencies.
- Mapped routes, shell, auth infrastructure, PWA, assets, and styles.
- Identified ERP-specific UI and reusable shell technical infrastructure.
- Documented what could become the future Shell and potential MFE boundaries.
- Confirmed the current app is ERP-oriented and should not be converted to a restaurant UI during this phase.

**Validation:**
- Angular build checks for the active project were verified: `npm run build:shell` or the equivalent active Angular build passes in the current repo state.
- No app files were changed as part of the audit.

**Remaining:**
- No destructive migration work was performed.
- Shell refactor and restaurant UX blueprint remain for the next prompt.

## 1. Repository and Angular Configuration

The repository is an Angular + Express + PostgreSQL application with a single Angular project named `infra-erp` in `angular.json`.

Current Angular configuration:

- Angular application source: `client/src`
- Browser entry point: `client/src/main.ts`
- Angular config: `client/src/app/app.config.ts`
- Routes: `client/src/app/app.routes.ts`
- Global styles: `client/src/styles.css`
- SCSS entry: `client/src/styles.scss`
- PWA config: `client/ngsw-config.json`
- Manifest: `client/src/manifest.webmanifest`
- Development proxy: `proxy.conf.json`

Resolved package versions observed from the repository/toolchain:

- Angular CLI: 21.x
- Angular core/router/service worker: 21.x
- TypeScript: 5.9.x
- RxJS: 7.8.x
- Node compatibility requirement: Node 18 or newer
- Package manager: npm

The Angular application uses standalone components and provider-based configuration rather than NgModules.

## 2. Route Map

The active route map is guarded by `authGuard` outside `/login`.

### Public route

- `/login`

### Authenticated shell routes

- `/dashboard`
- `/crm`
- `/crm/manage`
- `/customers`
- `/customers/new`
- `/customers/:id/edit`
- `/projects`
- `/projects/new`
- `/projects/:id/units`
- `/projects/:id/edit`
- `/sales`
- `/sales/manage`
- `/payments`
- `/payments/manage`
- `/super-admin`
- `/super-admin/company/new`
- `/super-admin/company/:id/access`
- `/super-admin/company/:id/edit`
- `/company-admin`
- `/company-admin/users`
- `/company-admin/users/manage`
- `/company-admin/users/manage/:id/edit`
- `/company-admin/manage`
- `/documents`
- `/documents/manage`
- `/commissions`
- `/reports`
- `/profile`
- `/portals`
- `/portals/new`
- `/portals/:id/edit`
- `/roles`
- `/roles/new`
- `/roles/:id/edit`

The empty authenticated path redirects to `/dashboard`; unknown paths redirect to the shell root.

## 3. Component Map

### Shell/layout

`client/src/app/features/shell/`

- application header
- sidebar navigation
- profile menu
- portal/company context display
- logout behavior
- router outlet host
- responsive sidebar behavior

### Authentication

`client/src/app/features/auth/`

- login form
- username/password validation
- legacy auth response handling
- post-login dashboard redirect

### ERP feature areas

- `dashboard/` - ERP dashboard
- `crm/` - inquiry/lead workflows
- `customers/` - customer CRUD
- `projects/` - property projects, units, and forms
- `sales/` - sale lifecycle
- `payments/` - payment lifecycle
- `commissions/` - commission workflows
- `documents/` - document workflows
- `reports/` - ERP reports
- `roles/` - role administration
- `company-admin/` - company user administration
- `super-admin/` - company and access administration
- `portals/` - portal management
- `profile/` - user profile

## 4. Reusable UI and Technical Infrastructure

Potentially reusable for the future Shell after terminology and contracts are replaced:

- standalone Angular bootstrap
- provider-based `app.config.ts`
- router host and guarded shell layout
- responsive header/sidebar composition
- profile/logout interaction pattern
- HTTP interceptor location
- route guard location
- API base URL injection token
- signal/computed auth state pattern
- shared global CSS reset and variables
- PWA registration and manifest wiring
- development API proxy configuration

These are structural assets only. They should not be migrated with their ERP labels or domain behavior unchanged.

## 5. ERP-Specific UI

The following areas are ERP-specific and replacement candidates rather than Restaurant Platform candidates:

- projects and units
- sales
- commissions
- property-style CRM/inquiries
- customers in the ERP context
- payments in the ERP context
- company administration
- super administration
- portals
- ERP reports
- ERP roles
- ERP documents
- dashboard semantics

The shell navigation and labels also contain ERP language such as company, portal, project, inquiry, sale, and commission.

## 6. Theme and Styling Audit

The active global stylesheet is `client/src/styles.css`.

Observed styling characteristics:

- CSS variables for heading/body fonts and base colors
- Space Grotesk headings
- IBM Plex Sans body text
- pale blue gradient/radial background
- global box-sizing/reset
- component-local SCSS files

The shell component uses a separate visual language with:

- Roboto/Rubik font declarations
- purple Cuba-style accent colors
- white card/header/sidebar surfaces
- legacy Cuba/ERP branding

`client/src/styles.scss` references a `public/assets/scss/app.scss` path that is not part of the current repository structure and is not the active style entry in `angular.json`.

Theme conclusion:

- preserve style isolation and CSS variable patterns
- do not treat the current Cuba/ERP branding as the future Restaurant design system
- extract shared tokens later into `packages/theme`
- introduce shared UI primitives later in `packages/ui`

## 7. PWA Audit

PWA support is enabled through Angular service worker providers and `client/ngsw-config.json`.

Current behavior:

- app shell files are prefetched
- assets are lazy-loaded and prefetched on update
- `/api/**` uses a freshness strategy
- API cache size is 100 entries
- API cache age is one day
- request timeout is ten seconds

Risks and future review items:

- broad `/api/**` caching needs endpoint-specific review for authenticated data
- manifest still identifies the product as InfraSpace ERP
- theme colors and icons are legacy
- offline Restaurant/POS behavior is not defined yet

## 8. Assets Audit

The repository contains a small icon set under `client/src/assets/icons`:

- `icon-192.svg`
- `icon-512.svg`

No Restaurant-specific imagery, design-system assets, icon library, or MFE assets are currently present.

## 9. Shell Conversion Candidates

The future Shell can reuse the following boundaries:

- application bootstrap
- global routing host
- global layout host
- authentication/session integration point
- organization/workspace/restaurant/outlet context host
- global notifications and error boundaries
- shared theme loading
- PWA registration
- future MFE registration/mount points

The Shell must not own:

- menu business rules
- orders
- POS
- kitchen/KDS
- inventory
- procurement
- payments
- customer/loyalty workflows

## 10. Candidate MFE Boundaries

Recommended future Angular MFE boundaries:

1. Identity/Auth
2. Organization/Workspace administration
3. Restaurant/Outlet administration
4. Menu/Catalog
5. POS
6. Orders
7. Kitchen/KDS
8. Inventory/Procurement
9. Customer/Loyalty
10. Reporting/Analytics

Identity/Auth may remain inside the Shell initially. The other boundaries should be introduced only after their backend contracts are stable.

## 11. Comparison With Target Restaurant Platform

| Area | Current repository | Target platform |
| --- | --- | --- |
| Application shape | Single Angular ERP app | Shell plus independently owned MFEs |
| Context model | Company/portal context | Organization/workspace/restaurant/outlet context |
| Auth | Legacy username/company-compatible flow | Identity Service email/session contract |
| Navigation | ERP modules | Context-aware Restaurant Platform navigation |
| Domain UI | Projects, sales, CRM, payments | Restaurant, outlet, menu, order, POS, operations |
| Theme | Cuba/ERP styling | Shared platform tokens and UI package |
| PWA | Generic ERP API caching | Carefully scoped platform/offline strategy |
| MFE | None | Incremental Angular Module Federation |

## 12. Audit Findings and Recommended Next Prompt

Key findings:

- Angular version and dependency foundation are suitable for continued work.
- The current application has a usable shell/layout pattern.
- The route and component graph is strongly ERP-specific.
- The existing auth/session implementation is temporary and does not match the future Identity API contract.
- The PWA foundation is reusable but its caching and branding require later revision.
- No MFE conversion should happen during this audit.

Recommended next prompt:

> Establish the Restaurant Platform Shell contract: remove or quarantine ERP navigation from the active shell, align the shell auth client with the Identity/Gateway contract, define Organization/Workspace/Restaurant/Outlet context interfaces, and preserve the existing PWA/bootstrap infrastructure without introducing Module Federation yet.

No application files were modified by this audit.

## Result Log (final)

**Status:** Completed

**Outcome:**
- Repository and Angular UI audit completed successfully.
- The active project was mapped and documented.
- The current app was classified as ERP-oriented and suitable only as a technical starting point.
- The next prompt should focus on the Restaurant Platform Shell blueprint and UX foundations.

**Build/test outcome:**
- Angular build for the active project passed in the audited repository state.

**Next prompt:**
- Prompt 002: Restaurant Platform UX Architecture & Angular Shell Blueprint.
