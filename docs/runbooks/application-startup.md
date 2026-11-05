# Application Startup Runbook

## Preconditions

1. Select `NODE_ENV=staging` or `production` explicitly.
2. Inject independent high-entropy JWT access/refresh secrets and the PostgreSQL connection through the deployment secret manager.
3. Configure exact `CORS_ALLOWED_ORIGINS`; do not use `*`.
4. Set `TRUST_PROXY` to the exact trusted hop count/name/IP/CIDR chain; keep it false when directly exposed.
5. Set TLS/SSL options for PostgreSQL as required. Redis is optional; if enabled in production, use an authenticated `rediss://` URL or password-protected deployment.
6. Keep `OPENAPI_ENABLED=false` in production unless policy explicitly allows protected documentation.

## Start

Run the built application with `npm run server:start` or the production container. Startup validates config before listening, authenticates PostgreSQL when configured, starts Redis in bounded degraded mode if optional/unavailable, creates one integration/realtime runtime, applies HTTP timeouts, then listens.

For Docker deployment, run explicit migrations before starting application instances:

```sh
npm run server:migrate
npm run server:start
```

The application does not call Sequelize `sync()`; migrations are authoritative.

## Verify

1. `GET /api/v1/health` returns liveness and safe dependency state.
2. `GET /api/v1/health/readiness` reports PostgreSQL ready. Redis may be `DEGRADED` while readiness remains HTTP 200 if PostgreSQL is healthy.
3. With a user granted `integration-diagnostics.READ.RESTAURANT`, inspect `GET /api/v1/integration/health` and `/api/v1/integration/config`.
4. Confirm `X-Request-Id` and `X-Correlation-Id` are returned on HTTP responses.
5. Run authenticated REST and, when enabled, WSS smoke checks through the configured proxy.

Do not paste secret values into logs or incident tickets. Configuration failures report environment variable names only.
