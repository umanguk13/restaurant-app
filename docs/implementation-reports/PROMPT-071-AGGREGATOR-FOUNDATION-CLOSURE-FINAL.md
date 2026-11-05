# Prompt 071 — Aggregator Foundation Closure Final Report

**Final status: PARTIAL**

Prompt 071 closed the safe Orders-ingress, retry-worker, and operations-UI gaps from Prompt 070. Backend unit/build gates, the complete Angular test suite/build, and a focused real-PostgreSQL acceptance run passed. This remains partial: there is no approved credential resolver or production Zomato/Swiggy adapter, no live provider acceptance, and no evidence that an aggregator-created Order proceeds through Kitchen/KOT processing. No live-provider connectivity or exactly-once delivery is claimed.

## Revalidation and classification

The Prompt 070 architecture and final report were re-read against the current implementation. The original aggregator foundation remains provider-neutral and fail-closed. Prompt 071 added a production-shaped Orders ingress and retry worker, plus a protected client operations surface, while preserving the limits imposed by missing provider and credential contracts.

| Area | Prompt 071 disposition | Evidence / remaining limit |
|---|---|---|
| Orders ingress and attribution | Implemented | Mapping-bound adapter invokes the existing Orders use case, derives tenant/outlet scope from the persisted mapping, and records a `SYSTEM` actor with aggregator provenance. |
| Orders idempotency under concurrent delivery | Implemented | Duplicate-key conflict recovery reloads the canonical Order and checks the request hash. Migration 035 adds uniqueness for restaurant-wide keys with `outlet_id IS NULL`. |
| Durable retry processing | Implemented, opt-in | Bounded sequential polling uses the PostgreSQL ledger and existing atomic event claim. It requires an explicitly injected adapter and is disabled by default. |
| Aggregator operations UI | Implemented | Lazy, protected Angular route with capability-gated read/create/update/retry operations; no enable/activation action is exposed. |
| Provider verification and credentials | Not available | No official partner contract, production verifier/adapter, or approved credential resolver is present. Provider mappings remain disabled and activation fails closed. |
| Kitchen/KOT workflow | Not established | Accepted aggregator Orders are `DRAFT`. The path does not directly create Kitchen/KOT work, and this acceptance did not prove downstream processing. |
| Live partner connectivity | Not implemented or claimed | Tests use synthetic adapters and mock signatures only. |

## Implemented changes

### Orders ingress and idempotency

- Added the internal aggregator ingress to the Orders presentation boundary. It uses the existing Orders application use case rather than writing Orders records through a second persistence path.
- The ingress receives the validated persisted mapping from the webhook service and takes restaurant/outlet scope from that mapping; provider payload scope is not trusted.
- Aggregator attribution is persisted as a `SYSTEM` actor with integration/provider/event metadata in the Orders audit/status history.
- On a concurrent idempotency-key uniqueness race, the losing Orders transaction rolls back, reloads the existing key and Order, verifies that the stored request hash matches, and returns that canonical Order. A different request hash remains a conflict.
- Added migration 035's partial unique index on `(restaurant_id, idempotency_key)` for rows where `outlet_id IS NULL`. This closes the PostgreSQL NULL-outlet uniqueness gap without changing outlet-scoped key behavior.
- The idempotency behavior makes repeat requests converge on a canonical Order; it is not an exactly-once delivery guarantee.

### Retry worker

- Added a PostgreSQL query for bounded due/recovered event candidates and a sequential polling worker. Each candidate is processed through the same atomic event claim used by existing webhook/manual retry handling.
- Event-level failures are logged in sanitized form and do not stop later candidates in the batch. The worker stops gracefully and validates its polling interval and batch size.
- Configuration is opt-in: `AGGREGATOR_RETRY_WORKER_ENABLED` defaults to `false`; `AGGREGATOR_RETRY_POLL_INTERVAL_MS` is bounded from 1,000 to 60,000 ms; `AGGREGATOR_RETRY_BATCH_SIZE` is bounded from 1 to 100.
- The runtime only creates the worker when an aggregator runtime with explicit adapters is supplied. No production adapter is included, so these settings alone do not activate provider processing.

### Protected operations UI and API contract

- Added a lazy Angular operations screen, client API service, and capability-protected navigation at `/integrations/aggregators`.
- Operators can inspect paginated mapping/event records, create disabled mappings, update supported metadata, disable mappings, and retry eligible events when authorized.
- The UI exposes only credential-configured/readiness state, not credential values. It does not allow a mapping to be enabled or claim provider readiness.
- Event responses and OpenAPI schemas include mapped outlet/account reference and update time, and continue to omit raw payloads and normalized order data.
- Updated the Integration architecture guide to distinguish the in-process domain-event publisher from the separate durable aggregator-event ledger and document the new limits and behavior.

### API and capability surface

- Existing routes remain protected by `aggregator-integrations.READ/CREATE/UPDATE.RESTAURANT` and `aggregator-events.READ/UPDATE.RESTAURANT`.
- The webhook callback remains unauthenticated for partner delivery by design, validates provider raw bytes through its registered adapter before normalization, and fails closed when no adapter/ingress runtime is registered.
- The UI and API continue to reject credential-reference input and mapping activation until the repository has a supported resolver and verified adapter.

## PostgreSQL acceptance

Acceptance ran against the exact loopback-hosted disposable database `restaurant_prompt071_aggregator_20261016_72bded28`. The database was created for this run, all **35 migrations** were applied, and the final runtime suite passed **5/5 tests** after the event-list metadata query update.

The suite exercised disabled mapping creation and outlet ownership validation, fail-closed behavior without a registered runtime, rejection of an unverified callback, synthetic verified event persistence and duplicate delivery, a real canonical Order through the existing Orders use case, authorized Orders retrieval, `SYSTEM` attribution, and due retry processing. The retry scenario verified that a future retry was not picked up early and that the event was processed when due. The persisted Order was `DRAFT`.

Migration 035's `down` and `up` functions were invoked directly against that database. The index was confirmed present before rollback, absent after rollback, and present after reapplication; the tracking table still recorded all 35 migrations.

This is synthetic provider acceptance only. It does not demonstrate official signature/timestamp/replay compatibility, partner order normalization, live provider delivery, exact-once semantics, or a process restart / multi-instance deployment. It also does not demonstrate Kitchen/KOT creation or progression.

## Authorization and data boundaries

- Mapping and event operations remain restaurant-scoped and capability-protected.
- The Orders ingress uses mapping-derived scope; payload-provided tenant/outlet values are not used to select the Order tenant.
- Mapping responses do not expose credential references, event responses do not expose raw or normalized order payloads, and logs/errors avoid raw provider data.
- The database-backed test confirmed protected Orders retrieval and aggregator attribution. The frontend test suite passed, but no authenticated interactive browser workflow was performed.
- No role grants are added automatically for the new UI; the seeded capability requirements must be assigned through the repository's existing authorization process.

## Files changed for Prompt 071

- `server/src/modules/orders/domain/entities.ts`
- `server/src/modules/integration/domain/aggregators.ts`
- `server/src/modules/integration/application/aggregator-webhooks.ts`
- `server/src/modules/integration/application/aggregator-retry-worker.ts`
- `server/src/modules/integration/infrastructure/aggregator-repository.ts`
- `server/src/modules/integration/presentation/routes.ts`
- `server/src/modules/orders/presentation/controllers.ts`
- `server/src/modules/orders/application/use-cases.ts`
- `server/src/modules/orders/infrastructure/migrations/035-enforce-null-outlet-order-idempotency.ts`
- `server/src/infrastructure/database/migration-runner.ts`
- `server/src/infrastructure/openapi/integration.openapi.ts`
- `server/src/config/app.config.ts`
- `server/src/config/env.ts`
- `server/src/app.ts`
- `server/src/server.ts`
- `server/tests/unit/aggregator-webhooks.test.ts`
- `server/tests/unit/aggregator-retry-worker.test.ts`
- `server/tests/unit/orders.use-cases.test.ts`
- `server/tests/unit/openapi.integration.test.ts`
- `server/tests/integration/aggregator.postgres.runtime.test.ts`
- `client/src/app/features/integrations/aggregator-api.service.ts`
- `client/src/app/features/integrations/aggregator-api.service.spec.ts`
- `client/src/app/features/integrations/aggregator-operations.component.ts`
- `client/src/app/features/integrations/aggregator-operations.component.html`
- `client/src/app/features/integrations/aggregator-operations.component.scss`
- `client/src/app/app.routes.ts`
- `client/src/app/core/services/navigation.service.ts`
- `client/src/app/core/services/navigation.service.spec.ts`
- `docs/architecture/integration-layer.md`
- `docs/implementation-reports/PROMPT-071-AGGREGATOR-FOUNDATION-CLOSURE-FINAL.md`

The worktree contained broad pre-existing modifications and untracked files before this task. They were preserved; this list identifies the Prompt 071 scope and does not imply the overall worktree is clean.

## Tests and builds

| Validation | Result |
|---|---|
| Backend TypeScript build | Passed |
| Full backend Jest suite | **255 passed**, 0 failed, **185 skipped**; 80 suites passed and 25 skipped (105 total) |
| Focused aggregator/Orders/OpenAPI Jest tests | **26 passed**, 0 failed; 4 suites |
| PostgreSQL aggregator HTTP/runtime suite | **5 passed**, 0 failed |
| Focused Angular service/navigation tests | **7 passed**, 0 failed |
| Full Angular/Karma suite | **167 passed**, 0 failed |
| Angular production/PWA build | Passed |
| `git diff --check` | Passed; Git emitted only existing LF-to-CRLF working-copy notices |

The production Angular build emitted existing budget warnings: initial JavaScript measured 879.09 kB against a 500 kB budget; stylesheet budgets were exceeded by POS (545 B), inventory (621 B), Orders (69 B), and online ordering (225 B). The aggregator operations screen was emitted as a lazy chunk (21.58 kB raw). No budget was raised.

The full backend run skips database-dependent/integration suites unless their required runtime configuration is enabled. The separate 5-test PostgreSQL aggregator suite was explicitly enabled and completed against the disposable database.

## Disposable database cleanup

After acceptance and migration rollback/reapplication, the exact disposable database was checked from the PostgreSQL maintenance database. Its configured owner and disposable database comment were verified, and there were zero active sessions. The database was dropped without force-terminating sessions, and a follow-up catalog query confirmed it was absent. No credentials or tokens are recorded in this report.

## Remaining limitations and next step

Status remains **PARTIAL**. The next bounded step requires official provider contracts and approval for a secret-management integration before implementation of a credential resolver and provider-specific adapter/signature/replay validation. Separately, the product owner must determine the intended review/acceptance transition from an aggregator `DRAFT` Order into Kitchen/KOT processing and validate that end-to-end. Browser acceptance of the protected operations screen is also still outstanding.

Prompt 071 is complete at the safe foundation boundary. Stop here for review; do not begin Prompt 072 as part of this work.
