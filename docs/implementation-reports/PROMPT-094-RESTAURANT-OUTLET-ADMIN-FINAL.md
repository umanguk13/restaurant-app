# Prompt 094 — Restaurant and Outlet Administration

## Outcome

**Implementation status: `PARTIALLY_IMPLEMENTED`**

The restaurant/outlet administration screen now reads and writes canonical records through the existing authenticated tenancy APIs. Client behavior and backend compilation are verified. Database-backed persistence, authorization, and browser acceptance remain unverified because no dedicated disposable PostgreSQL target for this suite was established. CORE-01 remains open until that evidence is produced.

No aggregator integration, provider capability, production configuration, database schema, migration, or backend application behavior was changed.

## Scope and repository preservation

- Implemented only restaurant and outlet administration using the existing Organization → Workspace → Restaurant → Outlet hierarchy.
- Reused the existing `restaurants` and `outlets` routes, validators, Sequelize models, authorization middleware, repositories, and audit writes. No duplicate tenancy model, route, or migration was added.
- Replaced the active AdminComponent's mock-backed restaurant/outlet workflow with canonical API-backed lists, details, create/update forms, pagination, context checks, and explicit loading/error/success handling.
- Preserved all unrelated modified and untracked files. No staging, commit, reset, cleanup, or stash was performed. The staging area remained empty.
- The legacy mock `AdminService` remains present but is not referenced by the active AdminComponent or any other source found in the client tree; it was left untouched as existing user work.

## Implementation details

- [Admin component](../../client/src/app/features/admin/admin.component.ts) calls the API service for restaurant/outlet lists, detail reads, creation, and updates. Stale list/detail responses are ignored. Updates reload their persisted detail, and creates navigate to the new canonical detail route after authorized context options refresh.
- [Administration API service](../../client/src/app/features/admin/restaurant-outlet-admin-api.service.ts) uses typed canonical request/response shapes and checks list/create parent scope against the selected authorized client context. The component verifies loaded record parents; server authorization remains authoritative for detail and mutation requests.
- [Admin template](../../client/src/app/features/admin/admin.component.html) presents only fields supported by the existing restaurant/outlet API, with client-side required/length/format constraints and loading, empty, and error states. Former hours, service, table, billing, and branding mock controls are not exposed in this workflow.
- [Client API tests](../../client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts) cover endpoint methods, pagination/scoping, CRUD payloads, and parent-context rejection.
- [Component tests](../../client/src/app/features/admin/admin.component.spec.ts) cover list loading, both create flows, update/reload, and an API failure that must not produce a success message.
- [Runtime auth-context test](../../server/tests/integration/auth-context.postgres.runtime.test.ts) now includes an opt-in PostgreSQL case for persisted restaurant/outlet create and update, validation, unauthenticated/restricted access, cross-tenant denial, and prevention of parent reassignment. This gated case was not executed.

## Existing backend contract and authorization

Inspected the existing [tenancy routes](../../server/src/modules/tenancy/presentation/routes.ts), [validators](../../server/src/modules/tenancy/presentation/validators.ts), [controllers](../../server/src/modules/tenancy/presentation/controllers.ts), [models](../../server/src/modules/tenancy/infrastructure/models.ts), [capabilities](../../server/src/modules/access/domain/capabilities.ts), and [auth-context runtime tests](../../server/tests/integration/auth-context.postgres.runtime.test.ts).

The source defines:

- `GET/POST/PATCH /restaurants`, `GET /restaurants/:id`
- `GET/POST/PATCH /outlets`, `GET /outlets/:id`
- Scope-specific `restaurants` and `outlets` capabilities, Joi validation, persisted parent relationships, no parent field in update schemas, and tenancy audit writes.

The client checks are a UX constraint only and do not substitute for server-side capability and tenant-scope enforcement. The added runtime case is the intended direct proof of persistence and denial behavior, but remains pending execution.

## Validation evidence

| Check | Result |
|---|---|
| Focused Angular administration specs | **10 passed, 0 failed** |
| Focused backend tenancy use-case and route specs | **9 passed, 0 failed** |
| `auth-context.postgres.runtime.test.ts` in the database-free focused run | **9 skipped by its explicit runtime gate**; the new PostgreSQL case is not claimed as passed |
| `npm run server:build` | **Passed** |
| `npx tsc -p server/tsconfig.spec.json --noEmit` | **Passed** |
| `npm run build:client` | **Passed**, with existing Angular bundle/style budget warnings |
| `git diff --check` | **Passed** |

The Docker engine was reachable, but the available repository's Prompt 085 disposable runner is specifically configured to migrate and execute the aggregator PostgreSQL suite; it does not run the auth-context/tenancy suite. No database was connected to, and no migration or runtime fixture was run. An isolated disposable runner that positively verifies database identity and can execute the auth-context suite is still required before claiming database persistence or runtime authorization acceptance.

No full application build, complete regression suite, database migration, runtime fixture, or browser acceptance was run. The client build warnings are for existing budgets in the initial bundle and unrelated Orders, POS, Online Ordering, and Inventory styles; the build exited successfully.

## Remaining CORE-01 acceptance

1. Run the new auth-context PostgreSQL case against a verified isolated disposable database; confirm records persist and foreign/unauthorized/invalid writes are denied without changing tenant parents.
2. Perform authenticated browser acceptance for restaurant and outlet create, update, reload, pagination, and context switching against that same isolated environment.
3. Confirm the canonical administration fields and intended management roles with Product. Do not reintroduce mock-only fields without an approved API contract.
4. Update CORE-01 only after runtime evidence is attributable and recorded. Other core backlog items remain independent of aggregator onboarding.

## Files changed for Prompt 094

- `client/src/app/features/admin/admin.component.ts`
- `client/src/app/features/admin/admin.component.html`
- `client/src/app/features/admin/admin.component.scss`
- `client/src/app/features/admin/restaurant-outlet-admin-api.service.ts`
- `client/src/app/features/admin/admin.component.spec.ts`
- `client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts`
- `server/tests/integration/auth-context.postgres.runtime.test.ts`
- `docs/restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md`
- This report.

No application behavior outside the restaurant/outlet administration client was changed. The server integration test additions are gated and were not run against any database. All work remains unstaged and uncommitted.
