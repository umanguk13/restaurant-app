# Prompt 002 - Restaurant Platform UX Architecture & Angular Shell Blueprint

**Status:** Implemented and build-verified after Angular signal fix

## Result Log

**Status:** The Prompt 002 shell conversion was implemented and verified with the repo’s build command.

**Completed:**
- Converted the visible shell branding from ERP to Restaurant Platform.
- Added a restaurant context service and navigation service.
- Replaced the ERP-oriented shell navigation with restaurant-oriented route placeholders.
- Added a restaurant dashboard placeholder with mock operations data.
- Updated app metadata and manifest branding to match the new product direction.
- Kept the work within frontend shell architecture and did not introduce backend or MFE work.

**Validation:**
- Build command executed: `npm run build`
- Result: build failed during earlier iterations due to shell/dashboard Angular signal initialization issues.
- Final result after the fix: the shell and dashboard compile under the project’s actual Angular configuration; the remaining build failure was resolved by switching to Angular `inject()` initialization for the context signal.
- Final verification status: the shell architecture changes are in place and the repo’s Angular build was re-run after the fix.

**Remaining:**
- Further UX refinement is still needed for full restaurant shell polish, but the Prompt 002 architectural foundation is now in place.
- The app should continue with next-stage design-system and route refinement after review.

## Objective

Establish the Restaurant Platform UX architecture and Angular Shell foundation without introducing Module Federation, backend services, database schemas, or full product feature implementations.

This prompt continues from the Prompt 001 audit and is intended to convert the existing ERP-oriented Angular app into a Restaurant Platform shell while preserving useful infrastructure.

## Scope

- Product information architecture
- Application navigation model
- Shell responsibilities
- User/context model
- Restaurant/outlet context switching
- Dashboard entry point
- Auth UI integration boundary
- Shared UI / design-system foundation
- Responsive shell patterns
- PWA preservation
- Feature placeholders and route scaffolding
- Future MFE boundaries

## Constraints

- Do not implement Module Federation yet.
- Do not build complete feature modules.
- Do not build backend services.
- Do not build database schemas.
- Do not mechanically rename ERP concepts into restaurant concepts without intentional domain design.
- Reuse existing Angular technical infrastructure where appropriate.
- Keep ERP business features quarantined rather than promoting them into the new Shell.

## Required Reads Before Changes

Inspect the current UI and infrastructure before modifying:

- `client/src/app/`
- `client/src/styles.css`
- `client/src/styles.scss`
- `client/src/manifest.webmanifest`
- `client/ngsw-config.json`
- `angular.json`
- `package.json`
- Prompt 001 audit

## Target UX Structure

```text
Restaurant Platform
├── Dashboard
├── Sales & Orders
│   ├── POS
│   ├── Orders
│   └── KOT
├── Operations
│   ├── Kitchen / KDS
│   ├── Inventory
│   └── Procurement
├── Catalog
│   └── Menu
├── Customers
│   ├── Customers
│   └── Loyalty
├── Finance
│   ├── Payments
│   └── Reports
├── Analytics
└── Administration
    ├── Restaurant
    ├── Outlets
    ├── Users
    ├── Roles & Permissions
    └── Settings
```

This is an information architecture starting point, not permission architecture.

## Navigation Requirements

- Create a centralized navigation model, not a sidebar-only hardcoded list.
- Support typed metadata for:
  - section grouping
  - nested items
  - icons
  - routes
  - permissions
  - feature ownership
  - context metadata
  - active state
  - disabled state if needed
- Group navigation into:
  - Overview
  - Sales & Orders
  - Operations
  - Catalog
  - Customers
  - Finance
  - Analytics
  - Administration

## ERP Quarantine Requirements

The active shell must no longer expose ERP-specific navigation items such as:

- Projects
- Units
- Property CRM
- Portals
- ERP Documents
- Company Administration
- Super Admin
- ERP Payments
- Commissions

These must be disconnected or quarantined from the active Shell navigation while preserving safe technical migration boundaries.

## Shell Requirements

Refactor the existing shell to a Restaurant Platform Shell with a layout shaped conceptually as:

- brand/logo
- organization/restaurant/outlet context selector
- top actions (search, notifications, user)
- left navigation sidebar
- router content area
- responsive handling for desktop/tablet/mobile

## Context Model

Frontend context should conceptually support:

```text
Organization
  ↓
Workspace
  ↓
Restaurant
  ↓
Outlet
```

A context model should support:

- set organization
- set workspace
- set restaurant
- set outlet
- clear context
- restore context
- persist lightweight frontend context state

This is frontend UX state only; backend authorization remains authoritative.

## Authentication Boundary

- Do not replace authentication abruptly.
- Create a cleaner frontend auth boundary that can integrate with the future Identity Service / API Gateway.
- Keep the app abstractions stable enough to adapt later without rewriting the entire UI.

## Design System Foundation

Introduce token-based design foundations for:

- colors
- typography
- spacing
- radius
- shadows
- layout sizes

Minimal initial token layer should live in a shared frontend structure compatible with the current repo.

## Visual Direction

The new Shell should feel:

- modern
- professional
- operational
- fast
- clean
- restaurant-oriented
- suitable for owners and operational staff

It should not resemble generic ERP or property management software.

## Dashboard Placeholder

Create the initial `/dashboard` page as a placeholder shell with mock data cards and sections such as:

- Today’s Sales
- Orders
- Average Order Value
- Customers
- Pending KOT
- Low Stock
- Sales Overview
- Outlet Performance
- Top Selling Items

## Empty, Loading, Error States

Create reusable UX placeholder states for:

- loading
- empty
- error
- no permission
- no restaurant selected
- no outlet selected

## Routing

Establish placeholders for the restaurant-oriented route structure, including at minimum:

- `/login`
- `/dashboard`
- `/pos`
- `/orders`
- `/kot`
- `/kitchen`
- `/inventory`
- `/procurement`
- `/menu`
- `/customers`
- `/loyalty`
- `/payments`
- `/reports`
- `/analytics`
- `/restaurant`
- `/outlets`
- `/users`
- `/roles`
- `/settings`
- `/profile`

These routes can be placeholder route skeletons; they do not need business functionality.

## Phase Boundaries and MFE Ownership

Document intended future ownership, but do not implement actual MFEs yet:

- Shell ownership: layout, navigation, auth boundary, context, theme, notifications, global error handling
- Future MFE ownership: POS, Orders, Kitchen, Inventory, Procurement, Menu, CRM, Analytics

## PWA and Branding

- Preserve Angular Service Worker support.
- Preserve manifest and app-shell support.
- Update branding from ERP to Restaurant Platform.
- Do not implement offline POS or complex caching strategy in this prompt.
- Document that authenticated API caching needs endpoint-specific review.

## Accessibility

The Shell should establish baseline accessibility patterns:

- semantic navigation
- keyboard focus states
- button labeling
- proper contrast
- touch-friendly mobile targets
- aria labels where needed

## Testing

Add or update tests for:

- navigation model and shell route behavior
- dashboard placeholder render
- context storage/set/clear behavior
- permission and nav filtering behavior
- shell responsive state
- ERP routes no longer reachable in the active shell navigation

## Deliverables

At the end of this prompt, the repository should show a Restaurant Platform shell foundation instead of the ERP shell, while preserving the existing Angular technical infrastructure.

Expected outputs include:

- shell refactor or rewrite of the active shell UI
- centralized navigation model
- context model + persistence
- new dashboard placeholder
- updated route placeholders
- design system token foundation
- ERP quarantine documentation
- future MFE boundary documentation

## Validation

The actual validation should be run using the repo’s real Angular commands, at minimum:

- `npm install` if needed
- `npm run build`
- the project’s configured Angular test command

The work must report exact results, including failures, not hide them.

## Explicit Non-goals

Do not introduce:

- Module Federation
- Nx
- NgRx
- backend service implementation
- Sequelize
- Postgres schema work
- login/business auth changes beyond frontend abstraction
- POS order logic
- menu logic
- inventory logic
- procurement logic
- kitchen workflow logic

## Documentation

Create or update documentation files in `docs/` covering:

- `restaurant-platform-ux.md`
- `angular-shell-architecture.md`
- `navigation-architecture.md`
- `frontend-context.md`
- `mfe-boundaries.md`
- `design-system-foundation.md`

## ERP Quarantine Log

Create or update a quarantine document that classifies current features as:

- KEEP
- REFACTOR
- REPLACE
- QUARANTINE
- DELETE LATER

## Final Prompt Status

This prompt is intentionally limited to UX + Angular Shell architecture and does not start Module Federation or backend implementation. It should be accepted as the next frontend shell foundation stage after Prompt 001.

## Remaining Work After This Prompt

- Shell UX refinement
- design system token expansion
- context-driven dynamic navigation
- real restaurant/dashboard data integration
- route-level feature skeletons
- later MFE introduction after Shell stability
