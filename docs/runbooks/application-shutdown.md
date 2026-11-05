# Application Shutdown Runbook

The process handles SIGTERM/SIGINT through one idempotent shutdown promise. The default deadline is 15 seconds and is configurable with `SHUTDOWN_TIMEOUT_MS`.

## Planned Shutdown

1. Send SIGTERM to the application process/container.
2. Confirm `SHUTDOWN_STARTED` and `SHUTDOWN_HTTP_STOPPED` structured log events.
3. Confirm realtime sockets receive a graceful close; clients reconnect and resubscribe.
4. Confirm HTTP in-flight work drains before Redis and PostgreSQL close.
5. Confirm `SHUTDOWN_REDIS_CLOSED`, `SHUTDOWN_DATABASE_CLOSED`, and `SHUTDOWN_COMPLETED`.
6. If the deadline is exceeded, investigate active requests/sockets; the server closes remaining HTTP connections and closes Redis/PostgreSQL before exiting non-zero.

Repeated SIGTERM/SIGINT signals do not execute cleanup twice. Never use `kill -9` as the first shutdown action; it skips cleanup and can interrupt accepted requests.
