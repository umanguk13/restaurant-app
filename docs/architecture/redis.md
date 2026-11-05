# Redis Platform Foundation

## Role and Data Boundaries

Redis is an optional acceleration/coordination service used for short-lived cache entries, idempotency coordination, locks, rate-limit counters, and temporary workflow state. PostgreSQL remains authoritative for all business data, financial records, balances, audit records, and domain invariants. No PostgreSQL business data is copied wholesale into Redis.

Business modules receive cache/repository abstractions. Only the Redis infrastructure package imports the Redis client. A Redis outage does not make ordinary HTTP reads unavailable when they can fall back to PostgreSQL.

## Configuration and Lifecycle

Redis is disabled by default. Configure `REDIS_ENABLED`, then use either `REDIS_URL` or host/port/username/password/database fields. `REDIS_CONNECT_TIMEOUT_MS`, `REDIS_COMMAND_TIMEOUT_MS`, `REDIS_RECONNECT_LIMIT`, and `REDIS_IDEMPOTENCY_TTL_MS` set bounds. Credentials are never logged or returned by diagnostics.

One `RedisPlatform` is created per application process. The Redis connection manager owns one `redis` client, listens for connect/ready/reconnecting/end/error events, reconnects with bounded exponential backoff, and closes during server shutdown. If enabled Redis cannot connect, the API process still starts; dependent features follow their documented fallback policy.

## Keys, TTL, and Serialization

`RedisKeyBuilder` centralizes names in the form `restaurant:<purpose>:<domain>:<scope>:<identifier-digest>`. Business cache, idempotency, lock, rate-limit, and temporary-state identifiers are SHA-256 hashed before entering the Redis key. Tenant scope and domain/purpose segments remain explicit for isolation/operations. Caller keys, IPs, credentials, JWTs, passwords, payment data, and raw gift-card codes are not embedded in keys.

Every cache, idempotency, lock, rate-limit, and temporary entry has a finite TTL. Central cache defaults are 30 seconds (SHORT), 5 minutes (MEDIUM), 15 minutes (LONG), and 2 minutes (settings). Idempotency defaults to 24 hours and can be changed with `REDIS_IDEMPOTENCY_TTL_MS`. Locks are capped at 30 seconds. Rate-limit windows and temporary-state TTLs are supplied explicitly by the caller.

Cache values use deterministic, versioned JSON. Dates serialize as ISO strings; decimal values stay strings; big integers serialize as strings. Invalid JSON or unsupported cache versions are treated as misses and removed. Sequelize model instances are not cached directly; settings adapters cache mapped domain DTOs.

## Cache Aside and Invalidation

The `CacheService` exposes `get`, `set`, `delete`, `exists`, `getOrSet`, and `invalidateByKey`. Redis read/write failures are counted and handled as cache misses/failure results. Cache-aside always invokes the existing source repository on a miss. The source write completes first; only then does the adapter invalidate its key.

Restaurant settings, outlet settings, and notification settings use tenant-aware cache adapters. Restaurant A and Restaurant B have disjoint keys. Settings invalidation is direct after successful PostgreSQL repository writes; Prompt 046 currently defines no settings-changed event, so the integration publisher is not given a synthetic event mapping. The settings cache uses a short Redis lock to coordinate concurrent cache refreshes; on lock failure it waits briefly for a fill, then safely falls back to the PostgreSQL loader.

No order/payment/inventory/loyalty/stored-value/customer/ledger data is cached by this foundation.

## Distributed Idempotency

`DistributedIdempotencyStore` uses atomic `SET NX PX` to select one owner for a tenant-scoped `(domain, scope, key)`. Stored state includes a fingerprint, PENDING/COMPLETED status, random owner token, created/expiry timestamps, and sanitized response metadata only. Same fingerprint while pending reports IN_PROGRESS; a completed matching fingerprint replays safe metadata; changed fingerprint reports CONFLICT. Lua scripts require the owner token to complete or remove a pending request. `fail` removes the owner’s pending record so a retry can start. Sensitive response keys are redacted before persistence.

The Redis provider is an additive infrastructure primitive and does not replace existing PostgreSQL idempotency in domain modules. If Redis is unavailable, the provider throws instead of claiming a distributed owner; callers must continue using existing PostgreSQL idempotency where that is already authoritative.

## Locks, Rate Limits, and Temporary State

`DistributedLockService` acquires short locks with `SET NX PX`, a random owner token, and Lua owner-checked release. Redis locks coordinate work only; they do not replace PostgreSQL transaction locks or constraints. The initial safe use is cache refresh coordination.

`RateLimitService` uses an atomic Lua `INCR` plus first-request `PEXPIRE` fixed window. On Redis failure it fails closed with `allowed: false` and a reset time for the requested window. `DISTRIBUTED_RATE_LIMITS_ENABLED` is off by default in development/test and on by default in staging/production. Selected login, refresh, password-change, public-ordering, realtime-connect, and realtime-subscribe paths use it; it is not applied broadly to internal APIs. To intentionally run staging/production without Redis, explicitly disable the feature flag and accept that those distributed limits are not active.

`TemporaryStateStore` delegates to the versioned cache and requires explicit TTLs. It is for ephemeral coordination/workflow values, not authoritative business state.

## Outage, Health, and Observability

Liveness remains HTTP 200 and includes only safe Redis enabled/status/latency metadata. Readiness reports `degraded` when Redis is enabled but unavailable while retaining HTTP 200 if PostgreSQL is healthy, because low-risk cache reads can fall back and Redis is not required for every request. PostgreSQL failure retains the existing 503 readiness behavior.

Protected `GET /api/v1/integration/health` reports Redis status/latency, cache hits/misses/errors, idempotency starts/replays/conflicts, lock acquisitions/failures, rate-limited requests, command errors, and active client connection state. It does not expose keys, values, URLs, credentials, or connection strings.

Structured logs cover Redis connect/ready/disconnect/error/reconnect/command/cache/idempotency/lock/rate-limit events without keys, payloads, credentials, or raw identifiers. After Redis recovers, the client reconnects and successful commands restore READY state without restarting the API.

## Local Development

The optional compose file is `infrastructure/docker/docker-compose.redis.yml`. Start Redis with:

```sh
docker compose -f infrastructure/docker/docker-compose.redis.yml --profile redis up -d
```

The development container binds to loopback, has a Redis ping health check, and intentionally uses no persistence because this workload is cache/coordination only. Stop it with:

```sh
docker compose -f infrastructure/docker/docker-compose.redis.yml --profile redis down
```

Use `REDIS_ENABLED=false` for PostgreSQL/API work that does not need Redis. For the default compose port, enable Redis and set `REDIS_PORT=6379`; select another local port if 6379 is already occupied.

## Production and Scaling Boundary

Production should use TLS, authentication, least-privilege ACLs, managed availability, memory limits, monitoring, and an eviction policy appropriate to cache/coordination data. Persistence should be chosen per workload, not used to turn Redis into a business source of truth.

Redis can later coordinate caches, rate limits, idempotency, and short locks across application instances. This prompt does not implement distributed Prompt 047 WebSocket fanout. Future realtime scaling needs a shared event transport/outbox plus gateway fanout. RabbitMQ and distributed WebSocket fanout remain out of scope.
