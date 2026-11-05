# Prompt 050-R Runtime Closure Checklist

No business-logic edits are permitted until environment establishment and
baseline runtime results identify a reproducible application defect. This
checklist tracks the single Prompt 050-R closure cycle.

## Environment establishment

- [x] Inspect prior Prompt 050 final report and deferred register.
- [x] Inspect current repository state and available test/runtime surfaces.
- [x] Inspect `.env` key names without displaying values or recording secrets.
- [x] Verify the `.env` PostgreSQL target is not used for acceptance (configured
  database does not exist).
- [x] Verify Docker Linux engine and Compose are available.
- [x] Verify an existing `.env` Redis connection is responsive without
  disclosing credentials.
- [x] Create an isolated Prompt 050 Compose stack, database, volume, and
  generated test-only credentials.
- [x] Verify PostgreSQL, Redis, app readiness, and absence of secret output.

## Acceptance execution

- [x] Fresh database migration up; all 27 migrations applied.
- [ ] Comprehensive primary/foreign key, unique/check, ledger, and orphan
  schema inspection.
- [x] Latest migration down/up on the disposable acceptance database.
- [x] Runtime-gated HTTP/PostgreSQL suites with real authentication: 91
  suites passed, 305 tests passed, 0 failed, 1 separately gated skip.
- [x] Redis live acceptance and outage/recovery behavior. The outage test
  required the explicit dedicated container name and passed without touching
  unrelated containers.
- [ ] Tenant/outlet authorization matrix and database isolation.
- [ ] 041 workforce performance lifecycle, concurrency, and rollback.
- [ ] 042 expenses/cash lifecycle, ledger, concurrency, and rollback.
- [ ] 043 feedback lifecycle, public boundary, idempotency, and audit.
- [ ] 044 CRM audience snapshot, suppression, rendering, lifecycle, and
  concurrency.
- [ ] 045 stored-value ledger, concurrency, and rollback.
- [x] Core 047 WebSocket authorization, scoped delivery, lifecycle, and
  cleanup runtime tests.
- [ ] Full 047 reconnect, heartbeat, revocation, and oversized-frame matrix.
- [x] 038 notification visibility, idempotency, and rollback runtime tests.
- [ ] 038 real-producer notification delivery boundary.
- [x] 046 order-event delivery and dispatcher handler-failure unit coverage.
- [ ] 046 event rollback suppression and cross-domain commit/rollback matrix.
- [ ] Seven cross-domain workflows and PostgreSQL financial assertions.
- [ ] OpenAPI runtime parity, persisted audit parity, and schema integrity.
- [ ] Security regression and dependency audit triage.
- [x] Linux SIGTERM/SIGINT in the isolated application container; graceful
  shutdown and readiness recovery were verified for both signals.
- [x] Production-like Docker build, non-root runtime, health/readiness, and
  PostgreSQL/Redis connectivity.
- [ ] End-to-end WebSocket acceptance through the built image.
- [x] Local backend runtime regression, focused Redis outage/recovery,
  backend build, and previously passing client build/tests.
- [ ] CI acceptance evidence.
- [x] Mark each prior deferred item CLOSED or REMAINING with evidence.
- [x] Update canonical Prompt 050 report; status remains PARTIAL unless every
  stated final status criterion passes.

## Safety boundaries

- Never use the developer `.env` database for destructive migration tests.
- Keep generated credentials in an ignored local file; never print them or
  copy them into committed files/reports.
- Do not stop, remove, or modify unrelated containers or databases.
- Fix application behavior only after a runtime test reproduces a defect;
  the stored-value root-auth interception was reproduced and then scoped to
  the router's stored-value route families.
- Do not start Prompt 051 during this cycle.
