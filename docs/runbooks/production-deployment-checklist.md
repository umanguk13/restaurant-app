# Production Deployment Checklist

## Before Deployment

- [ ] Select `staging`/`production` explicitly and validate with `npm run config:validate`.
- [ ] Inject strong, independent JWT access/refresh secrets and PostgreSQL credentials from the secret manager; never commit populated `.env` files.
- [ ] Configure exact CORS origins, credentials policy, trusted proxy hop/CIDR, HSTS, HTTPS, and production CSP compatibility.
- [ ] Confirm PostgreSQL TLS, pool bounds, capacity, backup/restore readiness, and migration status.
- [ ] Staging/production distributed rate limits default to enabled and require authenticated TLS Redis. Configure Redis memory/eviction, reconnect policy, and availability monitoring, or explicitly set `DISTRIBUTED_RATE_LIMITS_ENABLED=false` when accepting the reduced protection.
- [ ] Configure request/body/header/keep-alive/shutdown timeouts, login/public rate policies, and WebSocket limits.
- [ ] Build the non-root multi-stage image; inject `BUILD_VERSION`/`COMMIT_SHA`; do not bake secrets or certificates into it.
- [ ] Mount Nginx TLS certificates from the deployment secret system and confirm WebSocket upgrade forwarding.
- [ ] Confirm logs redact secrets and diagnostics require `integration-diagnostics.READ.RESTAURANT`.
- [ ] Run CI, Gitleaks, dependency audit review, backend tests/build, and client build.

## Deploy and Smoke Test

1. Apply reviewed PostgreSQL migrations before starting application instances.
2. Start the application behind the configured reverse proxy.
3. Confirm liveness, readiness, configured origins/security headers, and protected diagnostics.
4. Test authentication, a read-only tenant-scoped API, order read, settings cache read, Redis health if enabled, and WSS connection if enabled.
5. Confirm request/correlation IDs are present in response headers and structured logs.
6. Confirm PostgreSQL is the authoritative source and Redis outage behavior matches [redis-outage.md](redis-outage.md).

## Rollback

- Roll back the application image/config first according to deployment policy.
- Do not automatically down-migrate production. Review data compatibility and migration down behavior before any rollback.
- Restore previous secret/config versions through the secret manager; never print them into shell history or incident logs.
- Recheck readiness, PostgreSQL, Redis (if enabled), protected diagnostics, and tenant-safe API reads.
