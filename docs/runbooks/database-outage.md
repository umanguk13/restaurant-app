# Database Outage Runbook

PostgreSQL is authoritative and required for configured deployments. Redis cannot serve business records as a fallback.

## Detect

1. Public liveness `/api/v1/health` should continue returning HTTP 200 with minimal metadata.
2. `/api/v1/health/readiness` returns 503 and `database.status=unavailable` when PostgreSQL authentication fails; it exposes only a safe error code.
3. Protected integration diagnostics report configuration/pool counts, not connection strings.
4. Review `POSTGRES_STARTUP_UNAVAILABLE`, `DATABASE_UNAVAILABLE`, and request correlation IDs. SQL, host credentials, and connection URLs are not returned to clients.

## Respond

1. Verify PostgreSQL service, network route, TLS, credentials, pool saturation, storage, and connection limits through the approved secret/monitoring systems.
2. Do not restart the app repeatedly before confirming DB health; Sequelize readiness retries only when probes/requests are made.
3. After recovery, recheck `/api/v1/health/readiness`, then perform a read-only authenticated settings/order smoke test.
4. Review transaction and audit health. Do not reconstruct or migrate business state through Redis.

Database migrations are deployed explicitly and are not run automatically at application startup. Roll back application code according to deployment policy; only roll back a migration after confirming its down migration is safe for the current data.
