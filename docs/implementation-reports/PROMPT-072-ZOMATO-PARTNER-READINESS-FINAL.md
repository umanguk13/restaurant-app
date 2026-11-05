# Prompt 072 — Zomato Partner Readiness and Adapter Contract Discovery

**Overall status: `BLOCKED_ON_PLATFORM_FEATURE_GAPS`**

Prompt 072 was completed as a discovery and documentation task. The public Zomato developer pages were reviewed and actual repository behavior was inspected. No live adapter, production registration, credential resolver, schema/migration, Orders lifecycle change, mapping activation, partner form submission, email, or live provider request was made.

## Final readiness decision

| Dimension | Assessment | Evidence-based conclusion |
|---|---|---|
| Public documentation readiness | **Partially verified** | Official public pages expose eligibility requirements, critical feature list, onboarding sequence and operation families/relative paths. Full endpoint reference links require organization login and returned HTTP 401. |
| Technical architecture readiness | **Foundation is reusable; adapter not ready** | Existing aggregator boundary can safely verify raw bytes, normalize a restricted internal order, derive scope from a persisted mapping, deduplicate/retry, and create canonical Orders. No Zomato verifier, credential resolver, complete schema, external catalog crosswalk, outbound API or partner status projection exists. |
| Feature parity readiness | **Not met** | Public prerequisites require 100% critical-feature parity. The platform has internal Catalog/Orders/Kitchen capabilities but does not demonstrate Zomato-compatible order/menu/outlet flows. Multiple requirements are missing, including Zomato reject/return/MAC/status, menu/OOS/schedules, external charge/stock updates, and partner order alerts. |
| Partner access readiness | **Blocked/unknown** | No POC, authorized partner documentation, issued POS ID, credentials, test store, sandbox/mock package, onboarding acceptance or allowlisting record was found. No restricted endpoint was accessed. |
| Production readiness | **Not proven** | No measured >99.999% uptime, 24x7 rota, under-10-minute response evidence, security review of actual credentials, partner E2E, feature demo, pilot, load test or approval exists in evidence reviewed. |

The selected overall status is `BLOCKED_ON_PLATFORM_FEATURE_GAPS` because the published 100% feature-parity gate is not demonstrated and has concrete missing functionality. This is not an assertion that the platform can proceed independently: partner-gated schemas, authentication, test access and Zomato eligibility are parallel blockers. `READY_FOR_ADAPTER_IMPLEMENTATION` and `READY_FOR_CONTRACT_TESTS_ONLY` would overstate evidence.

## Public documentation findings

Official Zomato public sources were accessed on **2026-10-16**. The current [Prerequisites](https://www.zomato.com/developer/integration/docs/getting-started/prerequisites/) page says minimum **500 restaurants** or alternative **50,000 monthly orders**; all POS vendors must achieve **100% critical-feature parity**; a dedicated channel for 24x7 monitoring should include tech/product/operations PICs and provide a turnaround under **10 minutes**; overall uptime must be greater than **99.999%**. It also says Zomato makes the final eligibility decision. This differs from older/alternate figures stated in the user-provided prompt, so the presently accessible official page is cited; threshold interpretation must still be confirmed with Zomato.

The public [Milestones](https://www.zomato.com/developer/integration/docs/getting-started/milestones/) flow describes a Getting Started form, vendor onboarding, NDA, mock server, menu/order/outlet integration tests, E2E with actual Zomato endpoints, feature demo, a controlled two-restaurant pilot, monitoring of API latency/order fulfillment accuracy and gradual scaling. The [Pre-Integration Guide](https://www.zomato.com/developer/integration/docs/getting-started/development-for-integration/pre-integration/) says the Zomato POC creates the POS ID, configures webhook URLs/headers, shares API keys and requests whitelisting details; it names domains, test-store email IDs and IP addresses. The [Forms](https://www.zomato.com/developer/integration/docs/getting-started/forms/) page describes vendor/company details, webhook URLs, header configuration and environment base URLs.

Public [Order management](https://www.zomato.com/developer/integration/docs/api-documentation/order-management/), [Menu management](https://www.zomato.com/developer/integration/docs/api-documentation/menu-management/) and [Outlet management](https://www.zomato.com/developer/integration/docs/api-documentation/outlet-management/) pages provide operation names, purposes, and some relative paths. Menu operations include Add/Get Menu, processing/moderation callbacks and item stock. Outlet operations include delivery charge/status/timings/surge/logistics/self-delivery serviceability. Order operations include order relay, confirmation/rejection, ready/pickup/assigned/delivered updates, status-fetch reconciliation, rider status, ratings, complaints, cancellation and masked contact details.

The detailed official endpoint reference requires login with an organization email; navigation to its endpoint pages returned HTTP 401 and the message “Please login with your organization email ID first.” Payload/response schemas, auth headers/mechanism, signature format, timeouts, retry/ack behavior, status enums, rate limits, sandbox URL and production availability remain unavailable. No external API operation was attempted.

## Repository baseline

Current repository sources verify the following:

- `server/src/modules/integration/domain/aggregators.ts` defines provider, capability, adapter, mapping, normalized event/order and ingress interfaces. Zomato/Swiggy are `CONTRACT_PENDING` with all runtime capability flags false. The normalized order accepts internal catalog item/modifier UUIDs, quantities and supported item metadata only.
- `server/src/modules/integration/application/aggregator-webhooks.ts` resolves an enabled saved mapping before verification/normalization, verifies raw bytes before accepting normalized content, hashes raw payload, deduplicates by provider mapping/event identity, and drives the durable event/retry path.
- `server/src/modules/integration/presentation/routes.ts` exposes restaurant-scoped capability-protected mapping/event APIs. New mappings are disabled; credentials are not returned; credential-reference input is rejected; enablement returns conflict until verified adapter and credential resolver exist. The partner webhook route fails closed if no runtime adapter/Orders ingress is explicitly registered.
- `server/src/modules/integration/infrastructure/aggregator-repository.ts` uses PostgreSQL event persistence, unique mapping/event identity, atomic claims and sanitized listing. The opt-in sequential retry worker is disabled by default and only runs when a runtime is supplied.
- `server/src/modules/orders/presentation/controllers.ts` routes aggregator ingress through the existing Orders application use case using mapping scope and `IMPORT` attribution. It records integration/provider/external-event system attribution.
- `server/src/modules/orders/domain/entities.ts` defines internal statuses; `server/src/modules/orders/application/services.ts` defines the allowed transition map. `placeOrder` validates internal catalog prices/modifiers/totals before placing; confirmation is separate and a DRAFT cannot be confirmed.
- `server/src/modules/kitchen/application/use-cases.ts` rejects KOT creation from DRAFT and requires an eligible Order plus a matching active kitchen/station. KOT creation is separately authorized and idempotent. `ORDER_PLACED` integration subscribers are observational only.
- `client/src/app/features/integrations/aggregator-operations.component.html` offers disabled mapping creation, metadata update, event visibility and retry. It does not offer activation or expose credentials.

The current safe continuation is staff-mediated: webhook creates DRAFT; authorized staff place the Order; separately authorized staff create KOT work. No automatic acceptance, direct Kitchen persistence, menu synchronization or Zomato status outbound action is implemented.

Baseline test history is recorded in the previous reports: Prompt 071-R reports 5/5 PostgreSQL runtime tests, 27 focused server tests and 2 focused Angular tests; Prompt 071 reports historical full-suite/build results. These are historical evidence, not reruns for Prompt 072. This task changed documentation only, so code tests/builds were not rerun.

## Deliverables

1. [Partner readiness matrix](../integrations/zomato/PARTNER-READINESS.md)
2. [Contract inventory](../integrations/zomato/CONTRACT-INVENTORY.md)
3. [Platform mapping and lifecycle specification](../integrations/zomato/PLATFORM-MAPPING-SPEC.md)
4. [Critical feature gap analysis](../integrations/zomato/CRITICAL-FEATURE-GAP-ANALYSIS.md)
5. [Questions for the Zomato POC](../integrations/zomato/PARTNER-QUESTIONS.md)
6. [Prompt 072 final report](./PROMPT-072-ZOMATO-PARTNER-READINESS-FINAL.md)

## Top blockers

1. **Feature parity:** 100% of Zomato's critical list is not met or evidenced. There are missing partner operation flows, not just a missing adapter.
2. **Contract access:** detailed API references return 401; schemas, auth, acknowledgement/retry, order-state and financial semantics cannot be verified.
3. **Partner onboarding:** no eligibility decision, POC, POS ID, NDA state, test store, sandbox credentials, endpoint configuration or allowlisting evidence.
4. **Business/operations readiness:** restaurant/order-volume eligibility, uptime, 24x7 PIC channel, under-10-minute response and production support are unknown.
5. **Safety/security:** no approved credential resolver and no verified provider webhook/auth scheme; mapping activation must remain disabled.

## Next recommended prompt

After legal/business approval and Zomato POC assignment, run a bounded **partner-contract acquisition and reconciliation** prompt: obtain authorized schemas and access, record decisions for the open questions, update the mapping/gap documents, and produce a prioritized feature-parity plan for review. Do not implement the adapter until contracts, credentials/security design and product lifecycle semantics are explicitly approved.

## Quality gates and scope

- Repository status was captured before edits. The worktree was already broadly modified/untracked; unrelated changes were preserved.
- `git diff --check` was run before documentation edits as a baseline and will be rerun after them.
- Public pages and links referenced above were opened and checked in the browser. API-reference pages returned 401 as described; that is an access limitation, not a broken-link conclusion.
- No Markdown link checker/linter was present in project scripts, so no tool was added solely for this documentation task.
- No code, migrations, credentials, partner forms or confidential documents were added or changed.
