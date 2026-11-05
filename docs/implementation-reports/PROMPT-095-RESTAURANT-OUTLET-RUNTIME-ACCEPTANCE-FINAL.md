# Prompt 095 — Restaurant/Outlet PostgreSQL Runtime Acceptance

## Final status

**`RESTAURANT_OUTLET_RUNTIME_ACCEPTANCE_PARTIAL`**

The new gated tenancy acceptance test passed against a positively verified disposable PostgreSQL instance. It proved the covered restaurant/outlet persistence and authorization boundaries through authenticated HTTP requests plus database readback. CORE-01 remains `PARTIALLY_IMPLEMENTED` because authenticated browser acceptance was not available in the repository's isolated runner and was not claimed.

## Runner and isolation

Reused the established Prompt 085 isolated disposable runner instead of adding an unrelated PostgreSQL runner:

- Invocation: `.\scripts\run-prompt085-runtime.ps1 -Execute -AuthContext`
- The new explicit `-AuthContext` switch selects the auth-context suite; default behavior still selects the original aggregator suite.
- Runner: `restaurant_prompt085_runner`, built from `infrastructure/docker/Dockerfile.prompt085-runtime`, with source copied into the image, read-only root filesystem, `node` user, dropped capabilities, no host/source/Docker-socket mounts, and no published ports.
- PostgreSQL: `restaurant_prompt085_postgres`, attached only to internal network `restaurant_prompt085_internal`; no host port was published.
- The script refused resource reuse, generated a process-only random PostgreSQL password, independently verified resource ownership/network/volume/port properties, and restored its process environment on exit. No credential is recorded here.

Verified server identity before migrations:

| Property | Verified value |
|---|---|
| Database / user | `restaurant_prompt085_claim_fencing` / `prompt085_runtime` |
| PostgreSQL | 18.6 (`server_version_num` 180006) |
| PostgreSQL system identifier | `7698741926663692333` |
| Container ID | `441f9b56e9bbe06e913f22515e93d2a0934d45682c42c91bed67be8bb2f8d77f` |
| Internal server address | `172.19.0.2:5432` |
| Published database ports | None |

The identity returned by the runner's Sequelize connection matched the preflight identity. The `public` schema had no tables before migration. After the test suite, ownership-checked cleanup removed the runner/database containers, isolated network, dedicated volume, and test runner image; the script independently confirmed each task resource absent.

## Migration behavior

The runner invoked the repository `MigrationRunner.up()` only after identity verification and the empty-schema preflight. All 36 migrations applied successfully; the post-run status showed each applied, including the current terminal entries `035-enforce-null-outlet-order-idempotency` and `036-fence-aggregator-event-claims`. No rollback/down migration was run. The disposable container and its migrated test data were removed at cleanup.

Exact applied migration inventory:

`001-create-tenancy`, `002-create-access`, `003-create-authentication`, `004-create-audit-logs`, `005-create-restaurant-admin`, `006-create-catalog`, `007-create-orders`, `008-create-online-ordering`, `009-create-inventory`, `010-create-procurement`, `011-create-payments`, `012-create-customers`, `013-create-loyalty`, `014-create-reporting`, `015-create-notifications`, `016-create-workforce`, `017-create-workforce-leave`, `018-create-workforce-performance`, `019-harden-workforce-performance-concurrency`, `020-create-expenses-cash`, `021-seed-expense-capability-fix`, `022-create-feedback`, `023-create-crm-engagement`, `024-create-stored-value`, `025-add-wallet-order-tender`, `026-add-gift-card-order-tender`, `027-create-integration-permissions`, `028-create-kitchen`, `029-create-inventory-reorder-config`, `030-create-inventory-recipes`, `031-create-inventory-consumptions`, `032-create-inventory-consumption-reversals`, `033-add-completed-order-void`, `034-create-aggregator-foundation`, `035-enforce-null-outlet-order-idempotency`, `036-fence-aggregator-event-claims`.

No schema or migration code was changed for Prompt 095.

## Runtime suite and results

The runner executed the exact Jest path:

`node_modules/jest/bin/jest.js --config server/jest.config.cjs --runInBand --runTestsByPath server/tests/integration/auth-context.postgres.runtime.test.ts --verbose`

It explicitly set `AUTH_CONTEXT_RUNTIME=1`. Jest reported:

- **1 suite passed**
- **9 tests passed**
- **0 failures**
- **0 skipped**
- Runtime suite duration: **78.063 seconds**

Exact passing tests:

1. `authenticates all active users and returns only their assigned contexts and effective grants`
2. `persists authorized restaurant and outlet administration while enforcing parent tenant scopes`
3. `keeps restaurant-scoped Customer access available with an outlet selected without granting it to outlet-only users`
4. `rejects inactive login and unauthenticated, invalid, expired, and manipulated capability requests`
5. `denies forged organization, workspace, and restaurant headers and does not widen outlet access`
6. `denies cross-tenant, cross-restaurant, and cross-outlet mutations and proves authorized mutation controls`
7. `removes and reassigns a user role while matching independently derived complete capability sets`
8. `revokes effective capability through the access API and enforces denial on the protected API`
9. `revokes logout sessions, rejects stale refresh tokens, and preserves fixture tenant relationships`

The new restaurant/outlet case specifically verified:

- Authenticated organization administrator can list existing restaurants for its workspace without receiving another organization's restaurant.
- Unauthenticated restaurant creation returns 401; an invalid restaurant body returns 400; creating under a workspace in another organization returns 403.
- Authorized restaurant creation returns 201 and the created model can be read from PostgreSQL with the expected workspace parent. A subsequent PATCH returns success and the re-read record contains the updated name/status.
- Adding `workspaceId` in the restaurant update body is rejected with 400; the persisted parent remains unchanged. Reading another organization's restaurant is denied with 403.
- Restaurant-scoped outlet listing returns the expected existing outlet and excludes an outlet in another tenant.
- A restricted authenticated account cannot create an outlet (403); an organization administrator cannot create an outlet in another tenant's restaurant (403).
- Authorized outlet creation returns 201 and the database row retains the expected restaurant parent. PATCH and database readback confirm the name/status update.
- Adding `restaurantId` to the outlet update body is rejected with 400; the persisted restaurant parent remains unchanged.
- Existing fixture relationship checks and the pre-existing cross-tenant/cross-restaurant authorization tests passed.

These results establish only the exercised API/DB boundaries; they do not prove all possible role/scope permutations or browser UX behavior.

The separate database-free regression command was also run:

`npm run server:test -- --runTestsByPath server/tests/unit/tenancy.use-cases.test.ts server/tests/integration/tenancy.routes.test.ts server/tests/integration/auth-context.postgres.runtime.test.ts`

It passed **9 tests across 2 suites**; the gated PostgreSQL suite was **skipped (9 tests)** in this non-runtime invocation. Those skips are not counted as runtime passes. The runtime execution above is the separate result with zero skips.

Additional focused regression commands:

- `npm test -- --watch=false --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts` — 10 passed.
- `npm run server:build` — passed.
- `npx tsc -p server/tsconfig.spec.json --noEmit` — passed.
- `npm run build:client` — passed with the existing bundle/style budget warnings listed above.

## Browser acceptance

**Not run; remains pending.** No Playwright/Puppeteer/WebDriver dependency, browser test configuration, or authenticated administration browser harness was found in the repository's package/test setup. The verified PostgreSQL runner intentionally has no published ports, and the integrated browser cannot join its internal-only Docker network or reach its container-only API/database services. This run did not expose a database or application service to the host to work around that boundary.

Therefore, login-to-screen navigation, restaurant/outlet list/detail/create/edit/reload in a browser, seeded pagination behavior, context switching, and browser-visible validation/authorization errors are not claimed as passed. CORE-01 remains partially implemented until an approved isolated browser setup supplies an authenticated frontend/API path to a disposable database.

## Regression checks

| Check | Result |
|---|---|
| Focused Angular administration specs | 10 passed; 0 failed |
| Backend tenancy use-case/route + gated auth-context, database-free | 9 passed; 9 runtime-gated tests skipped |
| `npm run server:build` | Passed |
| `npx tsc -p server/tsconfig.spec.json --noEmit` | Passed |
| `npm run build:client` | Passed; existing initial bundle and unrelated Orders, POS, Online Ordering, and Inventory style budget warnings |
| `git diff --check` | Passed; final report and link/whitespace checks also passed |

## Files changed for Prompt 095

- `scripts/run-prompt085-runtime.ps1` — added explicit `-AuthContext` suite selection while preserving existing default behavior and environment restoration.
- `infrastructure/docker/docker-compose.prompt085-aggregator-runtime.yml` — forwarded a default-off test-suite selector into the runner; isolation and no-port configuration unchanged.
- `server/tests/helpers/prompt085-runner.ts` — after existing target verification and full migration preflight, selects either the original aggregator test or the gated auth-context test; sets the auth runtime gate only for the latter.
- `docs/restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md` — records the API/PostgreSQL evidence and outstanding browser acceptance.
- This report.

No production application code, authorization policy, tenant-scope guard, provider capability, partner integration behavior, credential, or migration was changed. All work remains unstaged and uncommitted; unrelated worktree modifications were preserved.

## CORE-01 and next task

**CORE-01: `PARTIALLY_IMPLEMENTED`.** API persistence, validation, and tested server authorization boundaries now have disposable PostgreSQL evidence. Authenticated browser acceptance remains outstanding.

Next: establish an approved, isolated browser/API route to a disposable database and complete browser create/update/reload, pagination, and authorized context-switch checks. Do not begin catalog administration as part of this acceptance closure.
