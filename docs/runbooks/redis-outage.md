# Redis Outage Runbook

Redis is an optional cache/coordination service. PostgreSQL remains the source of truth.

## Detect

1. Check public `GET /api/v1/health` for Redis `enabled/status/latencyMs`; liveness must remain HTTP 200.
2. With diagnostics capability, inspect `GET /api/v1/integration/health` for cache/command/lock/rate-limit counters.
3. Review safe `REDIS_ERROR`, `REDIS_RECONNECTING`, `REDIS_DISCONNECTED`, `REDIS_COMMAND_FAILED`, and `REDIS_CACHE_*` events. Logs do not contain URLs, credentials, keys, or payloads.

## Expected Behavior

- Restaurant/outlet/notification settings reads fall back to PostgreSQL; writes commit to PostgreSQL and cache invalidation is best effort with bounded TTL fallback.
- Redis distributed idempotency fails closed and does not claim ownership; existing PostgreSQL idempotency in business modules remains authoritative.
- Distributed lock acquisition returns no lock on contention/unavailability. Do not continue a coordination-required action without a lock.
- Distributed rate limits fail closed with HTTP 429 for selected login/refresh/password/public-ordering/realtime policies when `DISTRIBUTED_RATE_LIMITS_ENABLED=true` (default in staging/production).
- Realtime remains process-local and does not depend on Redis fanout.

## Recover

1. Verify Redis host/port/network, ACL user, password, TLS certificate, memory, and eviction health without exposing credentials.
2. Restore the Redis service; the singleton client reconnects with bounded backoff.
3. Confirm Redis status returns `READY` and latency is non-null.
4. Verify a settings cache miss/hit and one safe invalidation; do not replay financial commands manually.
5. If recovery exceeds reconnect limit, correct the service/config and restart the application through the graceful shutdown/startup procedure.
