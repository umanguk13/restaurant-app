# Prompt 070 — Delivery Aggregator Foundation Final Report

**Final status: PARTIAL**

The provider-neutral foundation and its API/runtime safety boundaries are implemented and verified. Completion is partial because the repository has no official Zomato/Swiggy contracts, production adapters, credential resolver, or production Orders ingress; the client also has no aggregator UI. No live partner connection or persisted Orders workflow is claimed.

## Initial audit and classification

The existing Integration module was a process-local domain-event publisher. It had no aggregator provider adapters, webhook verification, durable provider-event ledger, credential service, or retry workflow. Orders already owns order lifecycle and canonical pricing; its supported create input is the only safe target for a future adapter. Kitchen remains downstream of Orders.

| Feature | Classification | Evidence |
|---|---|---|
| Zomato and Swiggy provider discovery | `CONTRACT_LIMITED` | Listed as planned providers with `CONTRACT_PENDING` and all live capabilities false. |
| Restaurant-scoped mapping administration | `API_INTEGRATED` | Protected list/create/update routes; new mappings are disabled and outlet ownership is checked. |
| Credential references and resolution | `CONTRACT_LIMITED` | No secret manager/resolver exists. API requests reject credential-reference fields; the nullable DB column is reserved. |
| Webhook verification boundary | `CONTRACT_LIMITED` | Raw bytes and a provider adapter verification interface exist, but no partner verifier is registered. |
| Durable event ledger and idempotency | `API_INTEGRATED` | PostgreSQL event persistence, unique event identity, atomic claims, bounded retry state, and sanitized status listing are implemented. |
| Retry scheduling | `CONTRACT_LIMITED` | Authorized manual retry and stale-claim recovery exist; no background scheduler/worker exists. |
| Orders ingestion | `CONTRACT_LIMITED` | A typed ingress port maps only supported order inputs; no production ingress/system-actor policy is registered. |
| Aggregator frontend workspace | `MISSING` | No aggregator UI, route, or client service exists in `client/src`. |
| Menu/account mapping, partner order status, menu sync, availability sync | `MISSING` | No corresponding partner contracts or supported APIs were found. |
| Provider signature/replay/timestamp semantics | `CONTRACT_LIMITED` | No official provider contract is present; no signature algorithm or replay policy was invented. |

## Implemented changes

- Added typed provider, mapping, normalized-order, event, adapter, and Orders-ingress contracts.
- Added a fail-closed webhook processing boundary that verifies raw bytes before event normalization, ignores body-supplied tenant scope, validates normalized input against the existing Orders input shape, and derives tenant/outlet scope from the saved mapping.
- Added migration 034 with restaurant/outlet mappings, a durable external-event ledger, uniqueness/check constraints, indexes, and restaurant-scoped capability definitions. No role permissions are assigned automatically.
- Added protected mapping, provider-discovery, event-list, and retry APIs. Outlet ownership is checked on creation; mapping/event reads and mutations are restaurant-scoped.
- Added safe event/mapping responses. Raw payloads and normalized orders are not returned; event listing does not select normalized JSON. Credential-reference input is rejected until a supported resolver exists. Mapping enablement returns `409` until a verified adapter and credential resolver are available.
- Added a configured 256 KiB webhook body limit and an IP-keyed distributed rate-limit policy of 60 requests/minute when distributed rate limits are enabled. The repository default disables that rate-limit feature.
- Documented endpoints and response contracts in OpenAPI and updated the Integration architecture guide.

### API and capability surface

- `GET /integration/aggregators/providers` — provider capability/status catalog.
- `GET` and `POST /integration/aggregators` — restaurant-scoped mapping list/create.
- `PATCH /integration/aggregators/{id}` — safe mapping metadata updates; enabling is rejected until the missing runtime dependencies exist.
- `GET /integration/aggregators/events` and `POST /integration/aggregators/events/{id}/retry` — restaurant-scoped sanitized event operations.
- `POST /integration/aggregators/webhooks/{provider}/{accountReference}` — unauthenticated partner boundary, fail-closed unless a verified adapter and Orders ingress are explicitly provided.

The authenticated operations reuse `aggregator-integrations.READ/CREATE/UPDATE.RESTAURANT` and `aggregator-events.READ/UPDATE.RESTAURANT`. Migration 034 adds these capability definitions but grants none to existing roles.

### Data and lifecycle boundaries

The normalized order permits only an existing order type, catalog menu-item/modifier UUIDs, quantities, and supported item metadata. It does not accept provider-supplied prices, taxes, discounts, payments, customer details, or tenant/outlet IDs. If a production ingress is later registered, Orders must remain authoritative for pricing and lifecycle.

Provider-event uniqueness is `(integration_id, external_event_id)`. A SHA-256 digest detects reuse of an event identity with different raw bytes. Event claims are atomic, the attempt limit is five, and retry delay is bounded exponential backoff. Retryable normalized order data is retained for recovery; success and terminal failure clear it. Stale processing records are recoverable after five minutes, while stale records at the attempt limit are terminalized.

The deterministic Orders idempotency key is derived from mapping and provider event identity. It is not evidence of exactly-once Orders persistence until a production ingress implements and verifies that idempotency contract.

## PostgreSQL runtime and HTTP evidence

Runtime tests used a fresh disposable PostgreSQL database, the repository's available local environment configuration, `AGGREGATOR_RUNTIME=1`, and explicit database selection. Passwords and tokens are not recorded here. All 34 migrations were applied; migration 034 down/up was also exercised during the disposable-database runs.

The final isolated runtime suite passed **4/4 tests**. It used synthetic organizations, users, roles, outlet, mapping, catalog item UUID, signed test payloads, and an injected test adapter/Orders ingress. The injected ingress is a test double and does not persist an Orders row.

| Request/scenario | Actual response | Persisted/asserted evidence |
|---|---|---|
| Create mapping with credential-reference input | `400` | Input rejected; no credential value accepted through the API. |
| Create valid restaurant/outlet mapping | `201` | `enabled=false`, `credentialConfigured=false`; mapping persisted in the selected restaurant. |
| Create mapping for a foreign-restaurant outlet | `403` | Ownership/context check rejected it. |
| Attempt to enable the mapping through the API | `409` | Fail-closed until a verified adapter and credential resolver exist. Test setup enabled its synthetic mapping directly in PostgreSQL solely to exercise the injected adapter. |
| Invalid webhook signature | `401` | Event count remained zero after the rejected callback. |
| Verified synthetic webhook | `202`, event `SUCCEEDED` | PostgreSQL event row had attempt count 1, the synthetic test order ID, and `normalized_order=NULL`. The test ingress call count was 1. |
| Duplicate verified delivery | `200` | Same event/order result; ingress call count remained 1. |
| Transient ingress failure | `202`, `RETRYABLE_FAILURE` | Attempt count 1, validated normalized order retained, and future `next_attempt_at` persisted. |
| Stale processing recovery | `200`, `SUCCEEDED` | Test changed the row's processing timestamp to six minutes old; a repeated delivery reclaimed it and cleared the normalized order. This simulates stale-claim recovery, not a real process restart. |
| Stale event at attempt limit | `409` from manual retry | Event became `TERMINAL_FAILURE`, error code `ATTEMPTS_EXHAUSTED`, normalized order cleared. |
| Event list | `200` | Response omitted normalized order and credential-reference fields. |
| No registered adapter/Orders ingress | `503` | Also verified against the compiled backend with mocks disabled; public callback failed closed. |
| Restricted mapping mutation/event read | `403` | Direct API requests denied. |
| Forged foreign tenant context | `403` | Direct API request denied. |
| Capability removed from synthetic role | `403` | Event read and retry remained denied after DB role-permission revocation. |

The runtime evidence establishes the foundation's persistence, scope, idempotency, and denial behavior. It does **not** establish provider signature compatibility, Orders-table persistence, real retry-worker behavior, or partner delivery acceptance.

## Authenticated browser acceptance

**Not run; not passed.** There is no aggregator UI or client route in the repository to exercise through a browser. The production Angular/PWA artifact built successfully, but a successful general shell render would not prove this feature. No authenticated partner workflow, UI mapping workflow, or browser-visible capability revocation exists for this foundation.

The compiled backend was started with no aggregator adapters or injected business mocks. A real HTTP callback request returned `503` with `No verified provider adapter and Orders ingress are registered.` The server was stopped after the smoke test. This is the intended fail-closed outcome, not live provider acceptance.

## Authorization and isolation

- Management routes use `aggregator-integrations.READ/CREATE/UPDATE.RESTAURANT`; event inspection/retry use `aggregator-events.READ/UPDATE.RESTAURANT`.
- Migration 034 seeds these permission definitions without granting them to existing roles.
- Database queries constrain mapping/event access by the selected restaurant; outlet mappings are checked against the selected restaurant and active outlet.
- Runtime requests verified restricted-user denial, direct mutation denial, forged-tenant denial, capability revocation, and foreign-outlet rejection.
- Production adapter-specific webhook authentication and partner tenant/account claims remain unverified because no provider adapter exists.

## Files changed

- `server/src/modules/access/domain/entities.ts`
- `server/src/modules/access/domain/capabilities.ts`
- `server/src/modules/integration/domain/aggregators.ts`
- `server/src/modules/integration/domain/contracts.ts`
- `server/src/modules/integration/application/aggregator-webhooks.ts`
- `server/src/modules/integration/infrastructure/aggregator-repository.ts`
- `server/src/modules/integration/infrastructure/migrations/034-create-aggregator-foundation.ts`
- `server/src/modules/integration/presentation/routes.ts`
- `server/src/infrastructure/database/migration-runner.ts`
- `server/src/infrastructure/openapi/integration.openapi.ts`
- `server/src/app.ts`
- `server/src/types/express.d.ts`
- `server/src/routes/index.ts`
- `server/tests/unit/aggregator-webhooks.test.ts`
- `server/tests/unit/openapi.integration.test.ts`
- `server/tests/integration/aggregator.postgres.runtime.test.ts`
- `docs/architecture/integration-layer.md`
- `docs/implementation-reports/PROMPT-070-AGGREGATOR-INTEGRATION-FOUNDATION-FINAL.md`

No client or unrelated Orders, Kitchen, Payments, Inventory, Procurement, Customer, Workforce, or Reports implementation was intentionally changed.

The worktree contained broad pre-existing modifications and untracked files before this task. They were preserved; the file list above identifies the scoped Prompt 070 edits and is not a claim that the entire repository worktree was otherwise clean.

## Tests and builds

| Validation | Result |
|---|---|
| Focused aggregator/OpenAPI Jest tests | **8 passed**, 0 failed, 0 skipped |
| Fresh PostgreSQL HTTP runtime suite | **4 passed**, 0 failed, 0 skipped |
| Full backend Jest suite | **250 passed**, 0 failed, **184 skipped**; 79 suites passed and 25 suites skipped (104 total) |
| Full Angular/Karma suite | **165 passed**, 0 failed; all 165 executed |
| Backend TypeScript build | Passed |
| Angular production/PWA build | Passed; budgets unchanged |
| `git diff --check` | Passed |

The production build emitted five budget warnings: initial JavaScript was 878.62 kB against a 500 kB budget; stylesheet budgets were exceeded by online-ordering (225 B), inventory (621 B), POS (545 B), and orders (69 B). No aggregator frontend code was added and no budget was raised.

One attempted migration command did not preload the repository's dotenv configuration and failed before connecting; the corrected command explicitly preloaded dotenv and applied all migrations. A later runtime rerun targeted a database already removed during cleanup and failed at connection setup; it was rerun against a newly named database, where all four tests passed. A compiled-server launch with database configuration disabled also could not start; the final compiled smoke was rerun against a migrated disposable database and returned the expected `503`. These setup attempts are not counted as final acceptance passes.

## Remaining limitations and completion criteria

Status remains **PARTIAL** until a verified provider contract, secret-reference resolver, production webhook adapter, production Orders ingress/idempotency policy, durable retry worker, and authenticated aggregator UI are implemented and accepted. Provider signature/timestamp/replay handling, partner order mapping and lifecycle behavior, actual Orders persistence, and browser workflow acceptance are therefore unverified. No Prompt 071 work was started.

## Disposable-resource cleanup

The following exact databases were confirmed by their disposable Prompt 070 comments/ownership, checked for active sessions, and verified absent after cleanup:

- `restaurant_prompt070_aggregator_20261015_d27e51ac` — owner `postgres`; zero active sessions before drop.
- `restaurant_prompt070_aggregator_20261015_80c50f11` — owner `postgres`; zero active sessions before drop.
- `restaurant_prompt070_aggregator_20261015_4f32a9cd` — owner `postgres`; final runtime evidence showed one synthetic organization, one mapping, three events, 34 migration records, and zero other active sessions before drop.
- `restaurant_prompt070_aggregator_20261015_b31c4e99` — owner `postgres`; 34 migration records and zero other active sessions before drop; used for the final compiled-backend smoke test.

All four database names were verified absent. The named temporary runtime diagnostic and Angular test-output files were removed. No database password or token is included in this report.
