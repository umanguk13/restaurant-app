# Prompt 048: Redis Platform Foundation

**Status: COMPLETE**

The Redis runtime and required acceptance gates passed. Redis remains optional, process requests fall back safely for cache reads, and PostgreSQL remains authoritative. Existing domain PostgreSQL idempotency and financial transaction behavior were not replaced.

## Implementation

- Client: official Node `redis` package, version 6.3.0, owned by one `RedisConnectionManager` per app. Startup, ready/error/disconnect/reconnect/close are handled with bounded retry, connect timeout, command timeout, safe logs, and recovery without app restart.
- Configuration: `REDIS_ENABLED=false` by default; supports URL or host/port/user/password/database, connection/command timeouts, reconnect limit, and configurable idempotency TTL. Credentials are never included in logs or diagnostics.
- Health: `/api/v1/health` stays live with Redis status; readiness reports `degraded` but HTTP 200 when PostgreSQL is healthy and Redis alone is unavailable. Protected `/api/v1/integration/health` exposes safe Redis status, latency, and aggregate metrics.
- Key strategy: centralized `RedisKeyBuilder`; tenant scope and domain/purpose are explicit and all scope/resource/caller identifiers are SHA-256 digested. No raw tenant identifiers, IPs, caller idempotency keys, tokens, credentials, or gift-card codes appear in keys.
- Serialization: deterministic, versioned JSON with Date/decimal/bigint handling, invalid-entry-as-miss, and response metadata redaction. Undefined values are rejected.
- TTLs: cache SHORT 30s, MEDIUM 5m, LONG 15m, settings 2m; idempotency default 24h and configurable; locks capped at 30s; rate-limit windows and temporary state TTLs are explicit.
- Cache: abstract `CacheService` with get/set/delete/exists/getOrSet/invalidateByKey. Restaurant, outlet, and notification settings use cache-aside DTO adapters. PostgreSQL writes finish before targeted invalidation. A short Redis lock coordinates settings cache refresh; failure falls back to PostgreSQL.
- Idempotency: `DistributedIdempotencyStore` uses atomic `SET NX PX`, PENDING/COMPLETED state, fingerprint comparison, owner-token-checked Lua complete/fail operations, safe response metadata, replay/conflict/in-progress results, and TTL. Existing PostgreSQL domain idempotency remains unchanged; Redis coordination errors are not treated as success.
- Locks: `DistributedLockService` uses short TTLs, random ownership tokens, and compare-owner Lua release. Lock contention/failure is closed for coordination-required work. The safe integration example is cache refresh, not financial mutation.
- Rate limits: atomic Lua fixed-window counters return allowed/remaining/resetAt. Redis outage fails closed. The provider is available without applying a broad API-wide rate policy.
- Temporary state: TTL-required typed store uses the same serialization and key policy.
- Docker: optional local Redis 7 profile in [docker-compose.redis.yml](../../infrastructure/docker/docker-compose.redis.yml), loopback-only, health-checked, bounded memory, no persistence.
- Docs: [redis.md](../architecture/redis.md); [integration-layer.md](../architecture/integration-layer.md) documents Redis boundaries and the absence of settings-changed integration events.

## Runtime Acceptance

- Redis: 7.4.11, isolated local Docker container on port 6380.
- PostgreSQL: 18.6, fresh `restaurant_redis_048` database; full migration chain 001–027 passed up/down/up and final migration status is fully applied.
- Cache miss/hit, source-backed restaurant settings read, update-after-PostgreSQL invalidation, tenant separation, outlet key separation, and ten concurrent cache refresh requests coalesced to one source load: PASS.
- Direct PostgreSQL verification confirmed updated settings persisted and no rows were created in orders, payments, stock balances, loyalty accounts, or gift cards.
- Ten concurrent same-key idempotency begins yielded one owner and nine in-progress results; replay, changed-fingerprint conflicts (including ten-way race), sanitized completion, owner failure/retry, and TTL expiry: PASS.
- Lock contention, ten-way acquisition race with one holder, wrong-owner release rejection, owner release, and TTL expiry: PASS.
- Twenty concurrent rate-limit calls with limit five yielded exactly five allowed; window expiry restored allowance: PASS.
- Temporary state set/get: PASS.
- Redis stopped while the app remained running: authenticated settings HTTP GET fell back to PostgreSQL; lock and idempotency coordination failed safely; rate limit failed closed; diagnostics showed degraded/unavailable. Redis restart restored READY without restarting the application: PASS.
- Diagnostics security: unauthenticated 401, authenticated without capability 403, authorized 200. Arbitrary `/integration/redis/status?key=...` is not exposed. Health contains no credentials/connection strings.
- Redis outage/runtime Jest acceptance: 2 tests passed. Redis infrastructure unit suite: 3 tests passed. Integration health/OpenAPI tests passed.

## Regression

- `npm run server:test`: PASS, 68 suites passed / 16 skipped; 189 tests passed / 101 skipped. Runtime-gated tests were separately executed against real Redis/PostgreSQL.
- `npm run server:build`: PASS.
- `npm run build:client`: PASS. Existing bundle/style budgets remain exceeded: initial JS 779.13 kB vs 500 kB; Online Ordering stylesheet 5.22 kB vs 5 kB; POS stylesheet 5.07 kB vs 5 kB.
- Docker Compose config validation: PASS.

## Failure Modes and Limits

- Redis disabled: cache adapters call the PostgreSQL loader; Redis coordination primitives are not reported as successful.
- Redis unavailable: cache reads use PostgreSQL and writes still commit to PostgreSQL; cache set/invalidation failures are counted and bounded by TTL. Distributed idempotency throws rather than claim ownership, locks fail closed, and rate limits deny conservatively.
- Redis does not own business data and no business tables were migrated. No RabbitMQ, Redis WebSocket fanout, external provider, or Module Federation was added.
- Prompt 046 has no settings-changed event, so settings invalidation is performed directly after successful PostgreSQL writes rather than by inventing an event.
- npm reported 19 audit findings (2 moderate, 15 high, 2 critical) during dependency installation; they were not triaged as part of this prompt.
