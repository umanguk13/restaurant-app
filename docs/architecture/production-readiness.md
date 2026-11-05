# Production Readiness Foundation

## Configuration and Secrets

`loadConfig` in `server/src/config/env.ts` is the single runtime configuration boundary. It validates `development`, `test`, `staging`, and `production`; normalizes environment values; checks API/database/Redis/security options; and deep-freezes the returned configuration. Application code consumes `AppConfig` rather than reaching into environment variables. Existing `process.env` reads used only by legacy test-only failure-injection hooks remain isolated to `NODE_ENV=test` and were not changed under this prompt's domain-scope constraint.

JWT access/refresh secrets must be independent and at least 32 characters. Production/staging reject known placeholders, low-diversity/repeated secrets, SQL logging, wildcard/empty CORS, insecure/all-trusting proxy values, localhost PostgreSQL hosts, enabled public OpenAPI, and enabled Redis without TLS and credentials. Validation errors name configuration fields only, never their values. The application does not implement a cloud secret manager; deployers inject values from one. `.env.production.example` contains empty or clearly non-working secret slots only.

## HTTP Security and Errors

Helmet applies `X-Content-Type-Options`, frame denial, strict referrer policy, Permissions-Policy, and a CSP allowing same-origin resources, data images, same-origin API plus configured CORS origins. The CSP allows inline scripts/styles for current Angular/Swagger compatibility; production OpenAPI UI is disabled by default. HSTS is enabled only in staging/production when configured. CORS uses exact configured origins and rejects wildcard credentials.

Express `trust proxy` defaults false and accepts boolean, hop count, known proxy names, IPs, or CIDRs. Production rejects `true` and world-trusting `/0` ranges. The provided Nginx config overwrites forwarded addresses with the immediate peer and sets HTTPS; deployments with an upstream load balancer must configure a narrow trusted hop/CIDR chain.

Production/staging error envelopes retain code, request ID, and correlation ID but return generic 5xx messages and empty details. Internal error objects, SQL, stack paths, and infrastructure strings are not returned. Unknown routes use a generic message rather than reflecting the original URL, which can contain a token.

## Logging, Correlation, Metrics, and Tracing

Pino logs structured service/environment metadata and redact authorization/cookie headers, passwords, secrets, tokens, DB/Redis URLs, gift-card codes, and payment fields. HTTP logs record method, route template, status, duration, request/correlation IDs, and trusted tenant/user context; global request bodies and raw URLs are not logged. Audit remains separate from technical logs.

`ApplicationMetrics` tracks aggregate HTTP request/error/duration counters by method, route template, and status class, avoiding user/order/request IDs as labels. Protected `/integration/config` returns safe app/build metadata, enabled feature flags, logging mode, PostgreSQL pool summary, and metrics. Existing `/integration/health` includes safe Redis and process-local realtime counters. No trace/span propagation dependency is installed; W3C trace context remains a future additive option.

## Startup, Health, and Shutdown

Startup validates config before app composition, authenticates required PostgreSQL, initializes optional Redis in degraded mode if unavailable, composes integration/realtime, configures HTTP timeouts, and listens. PostgreSQL remains required when configured. Redis-disabled operation continues normally. A Redis outage keeps liveness at 200 and readiness at 200/degraded when PostgreSQL is healthy; cache reads fall back, rate limits fail closed, and distributed locks/idempotency do not claim success.

`GET /api/v1/health` is minimal liveness plus safe dependency status. `GET /api/v1/health/readiness` checks PostgreSQL; PostgreSQL failure returns 503. Protected diagnostics require `integration-diagnostics.READ.RESTAURANT`.

SIGINT/SIGTERM share one idempotent shutdown promise. Shutdown stops HTTP accept, closes realtime, waits for in-flight HTTP to drain, closes Redis, then PostgreSQL, bounded by `SHUTDOWN_TIMEOUT_MS`. Uncaught exceptions/unhandled rejections trigger safe fatal logging and shutdown. If startup fails, created dependencies are closed before returning a generic startup error.

## PostgreSQL and Redis

Sequelize uses centralized pool min/max/acquire/idle values and optional SSL. SQL logging is disabled by default and production rejects it. Schema changes remain explicit migrations; production never calls `sequelize.sync()`.

Redis remains optional and process-local for shared cache/coordination. It never owns business records. Settings caches use PostgreSQL read-through/write-then-invalidate. Financial/order/inventory/loyalty/stored-value ledgers are not cached. Redis idempotency, locks, and fixed-window counters use atomic commands/Lua and tenant-safe hashed key components. See [redis.md](redis.md).

## Docker, Nginx, and CI

The Dockerfile is multi-stage, uses `npm ci`, installs production dependencies only in the final image, runs as non-root, accepts build metadata, exposes a configurable port, and probes liveness. `.dockerignore` excludes `.env`, private keys, dependencies, coverage, and local database files. The local compose stack uses development-only credentials and optional Redis; production secrets/certificates are not baked into images.

`infrastructure/nginx/nginx.conf` documents TLS termination, HSTS/security headers, body size and timeouts, WebSocket upgrade forwarding, and safe forwarded-header overwriting. Certificate files are mounted at deployment time, never stored in the repository.

GitHub Actions install dependencies, run the safe config validation command with synthetic test secrets, run backend tests/build and client build, and execute Gitleaks. Pull-request CI requires no production secrets.

## Deployment Assumptions and Failure Modes

Production must supply external PostgreSQL, strong JWT keys, exact browser origins, a trusted proxy policy, TLS certificates, backups, and authenticated/TLS Redis when `DISTRIBUTED_RATE_LIMITS_ENABLED=true` (the staging/production default). There are no external payment/messaging providers. Redis loss does not move or lose PostgreSQL business state; selected limited endpoints fail closed while ordinary cache-backed reads fall back. Realtime remains process-local; horizontal WebSocket fanout and brokers remain out of scope. See [production-deployment-checklist.md](../runbooks/production-deployment-checklist.md).
