# Prompt 050 Deferred Items

Unverified items are recorded explicitly; these entries do not assert that a
production vulnerability or defect exists.

## P050-001 — PostgreSQL runtime acceptance

- **Status:** CLOSED for isolated PostgreSQL environment establishment and
  the enabled runtime-gated backend suite. The broader domain acceptance
  matrix remains tracked by P050-003 and P050-004.
- **Domain:** Cross-domain acceptance, 041–047, tenant isolation, audit,
  financial integrity, migrations
- **Issue:** A fresh, dedicated PostgreSQL runtime environment was required
  to execute the gated HTTP/database acceptance.
- **Evidence:** The isolated PostgreSQL 18 stack applied all 27 migrations;
  the controlled latest-migration down/up cycle succeeded. The clean
  runtime-gated run passed 91 suites and 305 tests with one separately gated
  test skipped. The suites used real authentication and the fresh database.
- **Risk:** Isolation, ledger integrity, rollback, concurrency, migration
  integrity, and cross-domain transactions are only verified to the extent
  covered by those runtime suites; remaining criteria are listed below.
- **Why closed:** A fresh disposable database and dedicated credentials were
  created. No existing/shared database was repurposed.
- **Production blocker:** None established by this environment-availability
  item. Do not infer that the complete Prompt 050 integration gate is cleared.

## P050-002 — Redis runtime acceptance

- **Status:** CLOSED for the dedicated Redis runtime surface and its tested
  outage/recovery behavior.
- **Domain:** Redis 048, realtime 047, rate limiting, idempotency
- **Issue:** Redis-backed runtime behavior required a dedicated live instance
  and a safe outage target.
- **Evidence:** `redis.postgres.runtime.test.ts` passed live cache/tenant
  separation, TTL, idempotency replay/conflict/concurrency, locks, rate
  limits, and temporary-state tests. Its outage/recovery test passed with
  `REDIS_OUTAGE_CONTAINER=restaurant_prompt050_redis`; the test now requires
  an explicit target and did not stop any unrelated container.
- **Risk:** The tests establish the covered Redis primitives and outage path;
  they do not replace domain-specific verification tracked elsewhere.
- **Why closed:** A dedicated Redis container was available and tested.
- **Production blocker:** None established for the tested Redis runtime
  surface. The wider integration gate remains partial.

## P050-003 — Parked-domain HTTP/database acceptance

- **Status:** REMAINING.
- **Domain:** Workforce performance 041, expenses/cash 042, feedback 043,
  CRM engagement 044, stored value 045
- **Issue:** The default suite does not provide a completed real
  authenticated HTTP/PostgreSQL acceptance matrix for all parked domains.
- **Evidence:** Existing relevant tests include workforce unit/OpenAPI,
  CRM rule/OpenAPI, stored-value money/OpenAPI, and OpenAPI coverage for
  expenses/feedback. There are no dedicated PostgreSQL runtime acceptance
  test files for these five domains in `server/tests/integration`.
- **Risk:** Domain lifecycles, scope isolation, ledger atomicity, numbering,
  idempotency, and concurrency cannot be promoted to runtime-verified.
- **Why not fixed:** PostgreSQL is now available, but the repository still
  lacks dedicated runtime suites for these five domains that exercise the
  complete acceptance matrix. The stored-value authentication routing defect
  found by unrelated runtime login coverage was fixed; ledger behavior was
  not thereby verified.
- **Production blocker:** Unknown until runtime acceptance is performed;
  financial and tenant-isolation findings, if any, would be blockers.
- **Recommended future prompt/phase:** Add and execute isolated
  Supertest/PostgreSQL acceptance covering the Prompt 050 domain checklists,
  including ten-way concurrent operations and rollback assertions.

## P050-004 — Realtime, event, and notification integration acceptance

- **Status:** REMAINING, with partial runtime coverage completed.
- **Domain:** Realtime 047, integration events 046, notifications 038
- **Issue:** Event rollback suppression, exhaustive producer delivery,
  reconnect, heartbeat/revocation, and complete transport cleanup coverage
  are not yet verified against a live database and Redis runtime.
- **Evidence:** The enabled realtime, integration, and notification runtime
  suites passed against the dedicated stack. The run verified scoped
  WebSocket delivery/cleanup, order-event delivery to observer and realtime
  handlers, notification visibility and rollback, and selected tenant/outlet
  boundaries. A separate stale handler-count expectation was corrected and
  the clean full runtime suite passed.
- **Risk:** The verified runtime slices do not prove every producer,
  negative-scope, rollback, reconnect, or delivery-failure path.
- **Why not fixed:** Event rollback suppression, exhaustive event producer
  coverage, reconnect/heartbeat/revocation, and real-producer notification
  delivery remain outside the verified assertions. No fake business event
  was introduced.
- **Production blocker:** Not established; do not claim these integrations
  are GREEN until runtime acceptance is recorded.
- **Recommended future prompt/phase:** Extend the passing runtime suites with
  event rollback, transport failure/reconnect cases, and each current event
  producer; document channels with no producer as supported-but-not-emitted.

## P050-005 — Linux shutdown and Docker acceptance

- **Status:** REMAINING, with core container and signal checks completed.
- **Domain:** Platform readiness 049, deployment, process lifecycle
- **Issue:** Full Linux deployment acceptance, including all transport paths
  and CI evidence, was not established.
- **Evidence:** The isolated application image ran non-root with PostgreSQL
  and Redis; readiness passed. SIGTERM and SIGINT were each sent to the
  Linux application container; graceful-shutdown markers were observed and
  readiness recovered after restart. Docker-based WebSocket acceptance and
  CI evidence were not collected.
- **Risk:** Full deployment behavior and WebSocket connectivity through the
  production-like image remain unproven; the tested non-root, readiness,
  PostgreSQL/Redis, and signal paths passed.
- **Why not fixed:** End-to-end WebSocket checks through the built image and
  Linux CI acceptance evidence remain outstanding.
- **Production blocker:** Deployment readiness remains unverified; this is
  not by itself evidence of a failing shutdown implementation.
- **Recommended future prompt/phase:** Complete WebSocket/container and CI
  acceptance on Linux with synthetic test-only configuration and no secrets
  in image layers.

## P050-006 — Remaining dependency audit findings

- **Status:** REMAINING.
- **Domain:** Dependency security
- **Issue:** The full npm audit still reports 18 findings after compatible
  Angular and `piscina` security updates: 2 moderate, 16 high, and 0 critical. The
  production-only audit reports 2 moderate findings through `sequelize` ->
  `uuid`; development-tool transitive findings include `braces`,
  `http-cache-semantics`, and Angular CLI/build dependencies.
- **Evidence:** `npm audit` and `npm audit --omit=dev` were run against the
  updated dependency tree. The critical `piscina` advisory was cleared by
  pinning compatible `piscina@5.3.2` under npm `overrides`; server and client
  builds/tests passed afterward. npm recommends breaking major changes for
  remaining transitive fixes; patched registry versions were not consistently
  available.
- **Risk:** The full development/build toolchain retains audit findings.
  The production dependency finding is in Sequelize's UUID dependency; the
  advisory concerns specific UUID APIs and use with a caller-provided buffer,
  so exploitability in this application's actual code path was not
  established.
- **Why not fixed:** Forcing major upgrades or overriding package versions
  without a compatible verified release risks breaking the framework or
  Sequelize runtime. Compatible Angular router/service-worker security
  patches and the `piscina` patch were installed and verified separately.
- **Production blocker:** No critical production dependency finding was
  reported by `npm audit --omit=dev`; the two moderate runtime findings
  remain unresolved and require package/vendor-specific triage before a
  zero-vulnerability claim.
- **Recommended future prompt/phase:** Re-run audit after compatible upstream
  patches; assess Sequelize's UUID call paths and coordinate any ORM major
  upgrade separately. Keep the remaining development-tool advisories tracked
  and avoid `npm audit fix --force` without an upgrade plan.
