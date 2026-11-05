# Prompt 034B - Public Menu + End-to-End Online Ordering Runtime Verification

# Status

PARTIAL

PostgreSQL is installed and running locally, but the available connection credentials are not known. The repository example credentials fail PostgreSQL authentication with error `28P01`, so live migration and end-to-end database evidence cannot be claimed.

# Baseline

Prompt 034A had already hardened session expiry, token generation, and audit token sanitization. The remaining concrete implementation gap was the absence of a public menu endpoint.

# Public Menu

- Endpoint: `GET /api/v1/public/ordering-sessions/:sessionToken/menu`
- Session validation: reuses `buildSessionContext`, including active-channel checks and expiry enforcement.
- Tenant resolution: restaurant and outlet are derived exclusively from the ordering session.
- Catalog integration: uses existing Catalog repositories; no parallel menu entities were created.
- Menu selection: uses the current active default menu, with fallback to another current active menu for the restaurant.
- Filtering: active categories, active/available items, current outlet or global prices, current availability, active attached modifier groups, and active modifiers.
- Security: no restaurant, outlet, or menu scope parameters are accepted by the public route.
- Tests: focused public-menu unit tests passed.

# Public Order

- Existing endpoint retained: `POST /api/v1/public/ordering-sessions/:sessionToken/orders`
- Integration: delegates to the existing Orders use case.
- QR mapping: `source = QR`, `orderType = QR_ORDER`, session table context, session restaurant/outlet, and `orderingSessionId`.
- Online mapping: `source = ONLINE`, `orderType = ONLINE`, session restaurant/outlet, and `orderingSessionId`.
- Financial validation: existing Orders logic remains authoritative for prices, availability, modifiers, discounts, taxes, and totals. No client financial fields were added or trusted.
- Live PostgreSQL order persistence: NOT VERIFIED.

# Idempotency

The existing Orders idempotency behavior is preserved and the public route forwards `Idempotency-Key`.

- Same key + same payload: existing Orders replay behavior is covered by existing unit tests; public HTTP replay is NOT VERIFIED.
- Same key + different payload: existing Orders request-hash conflict behavior; public HTTP conflict is NOT VERIFIED.
- Different session: the session identifier is part of the delegated request hash, but live public HTTP isolation is NOT VERIFIED.
- Expired session: session validation occurs before delegation, and focused expiry tests pass; live replay bypass verification is NOT VERIFIED.

# Security

- Invalid token: route validation and session lookup reject it; focused use-case coverage exists.
- Expired session: rejected and transitioned to `EXPIRED`; focused regression passes.
- Cross-outlet QR table: public QR session creation delegates scope validation; live HTTP verification is NOT VERIFIED.
- Cross-restaurant: session-derived scope prevents client override; live HTTP verification is NOT VERIFIED.
- Inactive channel: existing session validation rejects it.
- Inactive QR table: public session creation now rejects an invalid or inactive QR table token instead of silently creating an unlinked session.

# Authorization

Existing authenticated admin routes continue using the repository authorization middleware for channels, tables, and sessions. The full public/admin HTTP authorization matrix for Prompt 034B was NOT VERIFIED through a live PostgreSQL-backed HTTP harness.

# Audit

Existing administrative audit behavior remains in the Catalog and Online Ordering controllers. Audit sanitization now removes explicit `sessionToken` and `qrToken` fields in addition to generic token names. Focused audit and online-ordering tests pass.

# PostgreSQL

NOT VERIFIED.

- PostgreSQL service: running locally.
- Port 5432: reachable.
- Repository example credentials: rejected with `password authentication failed for user "postgres"`.
- Migration up/down/re-up: NOT RUN.
- Live schema, end-to-end QR ordering, idempotency, and rollback: NOT VERIFIED.

# End-to-End

`QR -> session -> menu -> Catalog -> Orders -> PostgreSQL` is structurally wired, and the public menu plus existing order delegation compile and pass focused tests. The complete live PostgreSQL path is NOT VERIFIED.

# Rollback

NOT VERIFIED against PostgreSQL. The existing Orders transaction remains the transaction boundary; no new transaction manager was introduced.

# OpenAPI

Focused OpenAPI contract verification passed for:

- the public menu path and `PublicMenuResponse`
- the public order `Idempotency-Key` header
- the public order idempotency conflict response

# Tests

- Focused Prompt 034B suites: 3 passed (`online-ordering.public-menu`, `online-ordering.use-cases`, `openapi.online-ordering`)
- Focused Prompt 034B tests: 4 passed
- Full suites: 45 passed, 2 skipped
- Full tests: 139 passed, 5 skipped
- Skipped: existing PostgreSQL runtime suites requiring valid database credentials
- Public HTTP integration: NOT VERIFIED

# Builds

- Backend: passed (`npm run server:build`)
- Client: passed (`npm run build:client`), with existing bundle-budget warnings
- TypeScript: passed (`npx tsc -p server/tsconfig.json --noEmit`)

# Files Changed

- `server/src/modules/online-ordering/application/public-menu.ts`
- `server/src/modules/online-ordering/presentation/controllers.ts`
- `server/src/modules/online-ordering/presentation/routes.ts`
- `server/src/infrastructure/openapi/online-ordering.openapi.ts`
- `server/tests/unit/online-ordering.public-menu.test.ts`
- `server/tests/unit/openapi.online-ordering.test.ts`
- `docs/architecture/online-ordering.md`
- `docs/prompts/prompt-034b-public-menu-online-ordering-runtime-verification.md`
- `docs/prompt-log.md`

# Remaining Gaps

- Valid PostgreSQL credentials or an approved scratch database are required for migration up/down/re-up, live schema constraints, end-to-end ordering, public HTTP idempotency, rollback, and persistence verification.
- A complete Supertest public HTTP integration/security matrix is not yet backed by PostgreSQL.
- Admin authorization mutation tests and audit persistence tests were not newly added for this prompt.
- Public menu assembly currently performs per-item Catalog reads for prices, availability, and modifiers; this should be measured and optimized only if runtime evidence shows it is a bottleneck.
