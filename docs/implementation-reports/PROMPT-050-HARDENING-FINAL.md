# Prompt 050 Hardening Final Report

**Execution date:** 2026-10-03  
**Status:** **PARTIAL**  
**Integration gate:** Not cleared

## 1. Executive status

Backend and client compilation pass, the focused Angular suite passes, and
the runtime-gated backend suite passed against a fresh, isolated PostgreSQL
and Redis stack: 91 suites, 305 tests passed, and one separately gated test
was skipped. A targeted Redis outage/recovery run also passed. Runtime
acceptance exposed and led to fixes for stored-value middleware intercepting
unrelated login requests and a stale integration-handler count assertion.
The broader Prompt 050 gate remains partial because several parked-domain,
cross-domain, financial, schema, and CI acceptance criteria are still open.

The API contract can be used to prepare Angular client integration, but do not
describe the backend as having passed the comprehensive Prompt 050 checkpoint
or freeze it as a fully acceptance-verified contract.

## 2. Domains hardened

The runtime-reproduced stored-value routing defect was fixed by scoping
authentication to the router's stored-value route families instead of the
router root. This keeps unrelated routes such as `/auth/login` reachable
while retaining authentication for stored-value operations. No ledger or
financial business logic was changed. Runtime hardening for the parked
domains and most cross-domain acceptance remains deferred as listed in
[the deferred-items register](docs/architecture/prompt-050-deferred-items.md).

The directly affected Angular router and service-worker packages were updated
to the compatible 21.2.25 patch line. The installed Angular package tree was
aligned, and the critical development-only `piscina` advisory was cleared
with a 5.3.2 npm override. Client builds/tests passed after these updates.

## 3. Runtime environments

- Windows host; Node.js 24 and Chrome 154 were observed during test execution.
- Docker Linux containers ran the isolated PostgreSQL 18, Redis 7, and
  application stack on dedicated ports and a dedicated volume.
- The application image ran as UID 1000. Readiness reported PostgreSQL and
  Redis connected; the application recovered readiness after Redis outage
  and after SIGTERM/SIGINT shutdown tests.
- No production credentials, production database, or production services
  were used.

## 4. PostgreSQL databases used

One fresh, isolated Prompt 050 acceptance database was used. All 27
migrations applied successfully; the migration runner reported migrations
001–027 applied. A controlled latest-migration down/up cycle also succeeded
on the disposable acceptance database. The broader constraint, immutable
ledger, and orphan-record schema assertions remain open.

## 5. Redis environments

A dedicated Redis 7 container was used. The PostgreSQL/Redis runtime suite
passed cache isolation, expiration, idempotency replay/conflict and
concurrency, lock ownership and concurrency, rate limiting, and temporary
state checks. A separate outage/recovery run passed against the explicitly
selected `restaurant_prompt050_redis` container; no unrelated Redis container
was stopped.

## 6. Authentication acceptance

Runtime HTTP tests authenticated against the fresh database, including
successful login through the fully composed application router and
malformed/expired-token, inactive-user, and tenant-scope cases. The
comprehensive Prompt 050 authentication matrix across every endpoint and
domain remains incomplete. **AMBER.**

## 7. Authorization acceptance

Runtime acceptance exercised capability checks, context-override rejection,
and cross-tenant denial in customers, notifications, Redis-backed settings,
integration diagnostics, and other enabled suites. The complete Prompt 050
endpoint/capability/scope matrix is not yet established. **AMBER.**

## 8. Tenant isolation

Runtime suites exercised selected cross-tenant reads and writes, cached
settings, idempotency, notifications, and realtime boundaries against
PostgreSQL/Redis. The complete cross-domain read/create/update/delete/
calculate/export matrix remains unverified. **AMBER.**

## 9. Outlet isolation

Selected outlet visibility, timezone, and source-scope cases ran in the
workforce-leave, notifications, and realtime runtime suites. A unified
two-outlet isolation matrix across all required domains remains unverified.
**AMBER.**

## 10. 041 Workforce Performance

Workforce leave and core workforce runtime suites passed, including scoped
events, timezone handling, rollback, and selected ten-contender operations.
The separate 041 workforce-performance lifecycle, target/calculation,
attribution, export, rollback, and concurrency acceptance remains unverified.
**AMBER.**

## 11. 042 Expenses

Expense/cash OpenAPI coverage ran, but there is no dedicated real
HTTP/PostgreSQL acceptance suite for lifecycle, petty-cash ledger,
reconciliation, numbering, or concurrent settlement. **AMBER.**

## 12. 043 Feedback

Feedback OpenAPI coverage ran, but there is no dedicated real
HTTP/PostgreSQL acceptance suite for lifecycle, public/anonymous boundary,
moderation, attachments, idempotency, concurrency, or audit privacy.
**AMBER.**

## 13. 044 CRM

CRM rule and OpenAPI unit coverage ran. Segment calculation, immutable
campaign audience snapshots, suppression, template safety, lifecycle,
idempotency, and analytics were not verified against runtime data. **AMBER.**

## 14. 045 Stored Value

Stored-value money/OpenAPI unit coverage ran. The authentication-routing
regression was reproduced and fixed, but gift-card and wallet ledger/balance,
order allocation, refund, rollback, isolation, and concurrency assertions
against PostgreSQL were not run. **AMBER.**

## 15. 047 Realtime

The real WebSocket runtime suites passed authentication, scope checks,
committed order-event delivery, rate limits, and connection cleanup. A
complete reconnect, heartbeat, revocation, oversized-frame, and
cross-domain/outlet matrix remains unverified. **AMBER.**

## 16. 038 Notifications integration

Runtime notification tests passed direct-recipient and outlet visibility,
per-user read state, idempotency, bulk creation, tenant isolation, and
rollback checks. Delivery from each real business producer over WebSocket
remains unverified. **AMBER.**

## 17. 046 Integration events

Runtime order confirmation emitted an event handled by the observer and
realtime subscriber; dispatcher failure-isolation unit tests also passed.
Event rollback suppression and cross-domain event-after-commit evidence are
not fully established. The architecture remains process-local and
non-durable; no outbox or RabbitMQ was added. **AMBER.**

## 18. 048 Redis

Live Redis cache, idempotency, lock, rate-limit, TTL, tenant-key separation,
and outage/recovery behavior passed in the dedicated runtime environment.
This closes the Redis runtime acceptance item; broader application-domain
usage is still tracked separately. **GREEN for the tested Redis runtime
surface.**

## 19. Cross-domain workflows

The order-confirmation-to-realtime event workflow was exercised against real
PostgreSQL data. The complete set of seven required workflows was not
executed; the explicit procurement/receipt inventory boundary and the
remaining cross-domain workflows are still unverified. **AMBER.**

## 20. Financial integrity

Payment and loyalty runtime suites passed, but a complete cross-domain
PostgreSQL reconciliation matrix for order totals, payment allocations,
refunds, stored value, expenses, and petty cash was not run. The missing
stored-value and expenses domain suites are tracked separately. **AMBER.**

## 21. Concurrency

Redis primitives and selected workforce-leave operations passed
ten-contender tests. No full concurrency acceptance across target
calculations, expense settlement/numbering, feedback state, and
wallet/gift-card operations was performed. **AMBER.**

## 22. Idempotency

Redis and notification runtime tests verified selected replay, conflict, and
concurrent-start behavior. A complete command matrix across every
idempotency-claiming domain remains unverified. **AMBER.**

## 23. Rollback/failure injection

Reporting, notification, and workforce-leave rollback/failure-injection
tests ran. Cross-domain rollback at audit, ledger, snapshot, event, Redis,
and realtime-delivery boundaries remains incomplete. No production
failure-injection surface was added. **AMBER.**

## 24. Audit

Existing audit service, route coverage, authorization-audit tests, and
selected runtime rollback/audit cases passed. Persisted audit parity for all
listed domain command families, denied actions, and sanitized metadata was
not checked comprehensively. **AMBER.**

## 25. OpenAPI

Existing domain OpenAPI unit tests ran as part of the backend suite. A
complete generated-runtime route/validator parity sweep was not performed.
The spec remains generated by the runtime OpenAPI builder and is served at
`/api-docs` when enabled. **AMBER.**

## 26. Database integrity

The fresh database completed all migrations and runtime suites, but no
comprehensive assertions were run for primary/foreign keys, unique and check
constraints, immutable ledgers/audit, snapshots, numbering counters, or
orphan records. **AMBER.**

## 27. Migration integrity

All 27 migrations applied on a fresh database, the latest migration's
controlled down/up cycle succeeded, and the clean-database runtime run
completed. Comprehensive schema integrity assertions remain separate.
**GREEN for migration execution.**

## 28. Security regression

Existing and runtime auth, validation, error-redaction, logger-redaction,
authorization, tenant-manipulation, and public-boundary tests passed. The
full Prompt 050 matrix for injection, path traversal, XSS-sensitive fields,
oversized payloads, IDOR, and secret leakage was not run. **AMBER.**

## 29. Dependency audit

The compatible Angular package update removed the reported Angular router and
service-worker advisories. A compatible `piscina@5.3.2` npm override cleared
the critical development-only advisory and was validated with server/client
builds and tests. The resulting `npm audit` reports **18 findings**
(2 moderate, 16 high, 0 critical) across production and development
dependencies. `npm audit --omit=dev` reports **2 moderate** findings through
`sequelize` -> `uuid`. The UUID advisory concerns v3/v5/v6 when a caller
provides a buffer; actual exploitability in the application's path was not
established. Remaining development/build findings include `braces`,
`http-cache-semantics`, and Angular CLI/build transitive dependencies.
Suggested fixes include unavailable registry versions or breaking major
changes; they were not forced. **AMBER.**

## 30. Linux SIGTERM/SIGINT

SIGTERM and SIGINT were each sent to the isolated Linux application
container. Both produced graceful shutdown markers, and readiness recovered
after each restart. **GREEN for the tested container signal path.**

## 31. Docker acceptance

The application image was built and run non-root (UID 1000) with PostgreSQL
and Redis. Readiness passed, and the isolated app recovered after Redis
outage/recovery and both shutdown signals. End-to-end WebSocket acceptance
through the built container image and CI evidence were not collected.
**AMBER.**

## 32. Backend regression

The clean-database runtime-gated `npm run server:test` run passed:

- **Passed:** 91 suites, 305 tests
- **Failed:** 0
- **Skipped:** 1 test, gated separately for Redis outage acceptance

The separately enabled Redis outage/recovery suite passed both tests. The
integration-events runtime assertion was corrected to count both successful
handlers (observer and realtime subscriber), then passed in the clean run.

All runtime-gated suites were enabled for the clean run. The single skipped
test was the separately gated Redis outage case; it was then enabled with
`REDIS_OUTAGE_CONTAINER` set to the dedicated acceptance container and passed
in a separate run.

`npm run server:build` passed.

## 33. Client regression

- `npm run build:client` passed.
- `npm test -- --watch=false` passed: **5 tests**, 0 failed, 0 skipped.
- Angular build warnings remain: initial bundle 779.75 kB versus 500 kB budget;
  online-ordering styles 5.22 kB versus 5 kB; POS styles 5.07 kB versus 5 kB.

These are warnings, not build failures.

## 34. GREEN/AMBER/RED matrix

GREEN is limited to the specific Redis runtime surface, migration execution,
and Linux container signal path with evidence below. The overall gate remains
PARTIAL because important Prompt 050 domain, cross-domain, schema, and CI
criteria remain open. No confirmed RED production defect remains from the
runtime tests.

| Area | Status | Evidence boundary |
|---|---|---|
| Authentication | AMBER | Live DB login and selected token/scope cases pass; full endpoint matrix absent |
| Authorization | AMBER | Selected live capability and context-override checks pass; complete matrix absent |
| Tenant isolation | AMBER | Selected cross-tenant DB/cache/realtime assertions pass; full matrix absent |
| Outlet isolation | AMBER | Selected outlet visibility/timezone cases pass; unified matrix absent |
| Transactions | AMBER | Cross-domain rollback not verified |
| Concurrency | AMBER | Required domain concurrency matrix not run |
| Idempotency | AMBER | Global replay/conflict/concurrency matrix absent |
| Audit | AMBER | Existing tests pass; persisted parity incomplete |
| OpenAPI | AMBER | Unit coverage exists; full runtime parity absent |
| Database integrity | AMBER | No fresh-schema integrity assertions |
| Redis | GREEN | Dedicated live Redis, concurrency/TTL, and outage/recovery tests pass |
| WebSocket | AMBER | Scoped delivery and cleanup runtime tests pass; full lifecycle matrix absent |
| Integration events | AMBER | Order-event runtime delivery passes; rollback/producer matrix absent |
| Notifications | AMBER | Visibility/idempotency/rollback runtime tests pass; producer delivery absent |
| Financial integrity | AMBER | Payment/loyalty runtime suites pass; cross-domain reconciliation absent |
| Observability | AMBER | Unit coverage exists; failure-path runtime evidence incomplete |
| Configuration | AMBER | Build/config tests run; production runtime not deployed |
| Security | AMBER | Existing tests pass; audit findings remain; broad matrix incomplete |
| Docker | AMBER | Non-root image, DB/Redis readiness, and signals pass; container WebSocket/CI evidence absent |
| CI | AMBER | CI acceptance evidence not collected in this run |
| Migration integrity | GREEN | 27 fresh migrations applied; latest down/up cycle passed |

## 35. Deferred items

See [the deferred-items register](docs/architecture/prompt-050-deferred-items.md)
for evidence, risk, rationale, blocker status, and recommended follow-up for
PostgreSQL, Redis, parked-domain runtime coverage, realtime/events, Linux and
Docker, and dependency audit findings.

## 36. Frontend integration readiness

The contract conventions are documented in
[backend API integration readiness](docs/architecture/backend-api-integration-readiness.md).
Frontend client scaffolding and contract review can proceed. The backend is
not cleared to claim the stable, fully runtime-verified integration gate
until the remaining parked-domain, cross-domain, tenant/outlet, financial,
transaction, concurrency, idempotency, audit, realtime, security, schema,
and CI checks are completed.

## 37. Final status

**STATUS = PARTIAL**

This checkpoint did not meet the required runtime acceptance criteria.
Prompt 050 remains a single checkpoint; no Prompt 050A/050B/050C or follow-on
hardening prompt is created.
