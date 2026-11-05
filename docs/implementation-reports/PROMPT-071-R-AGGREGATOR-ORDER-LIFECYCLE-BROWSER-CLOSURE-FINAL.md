# Prompt 071-R — Aggregator Order Lifecycle and Browser Closure

**Final status: PARTIAL**

The existing Order lifecycle and the staff-mediated path from aggregator ingress to Kitchen/KOT were verified through the real PostgreSQL-backed Orders and Kitchen APIs. The authenticated aggregator operations UI was exercised in a browser against the compiled production PWA and a loopback-only synthetic API runtime. Mapping creation/update/persistence, event retry, restaurant-context isolation, logout, and unauthenticated route protection all behaved as expected.

This remains partial because there is no approved provider contract, credential resolver, or production Zomato/Swiggy adapter in the repository. The browser/API acceptance used a synthetic adapter and does not establish live-provider compatibility. A browser console 504 resource error was also observed during navigation/reload; it did not prevent the acceptance actions, but its source was not identified. No Prompt 072 work was started.

## Lifecycle discovery

The existing Order transition graph is:

- `DRAFT -> PLACED` or `CANCELLED`
- `PLACED -> CONFIRMED` or `CANCELLED`
- `CONFIRMED -> PREPARING` or `CANCELLED`
- `PREPARING -> READY`
- `READY -> COMPLETED`
- `COMPLETED -> VOIDED`

The aggregator ingress creates the canonical Order as `DRAFT` through the existing Orders use case. It does not bypass Order persistence or directly place/confirm the Order. The `DRAFT` is intentionally not Kitchen-ready.

The supported staff workflow is:

1. An authorized operator invokes `orders.PLACE.OUTLET`. The existing `placeOrder` use case checks the active menu item, outlet availability/pricing, modifiers, and calculated totals before transitioning `DRAFT -> PLACED` and recording the user-attributed status/audit history.
2. Confirmation, when required, is a distinct authorized transition. `DRAFT -> CONFIRMED` is invalid.
3. An authorized operator separately invokes Kitchen KOT creation with `kot.CREATE.OUTLET`. It verifies an eligible Order state and matching active kitchen/station, and creates the scoped KOT/items in `QUEUED`. A `DRAFT` Order is rejected; replay is idempotent.
4. `ORDER_PLACED` integration subscribers are observational log handlers only. There is no automatic Order-to-Kitchen consumer.

No payment precondition was found in the existing placement use case; none was added or assumed. This work did not change production lifecycle behavior, introduce automatic acceptance, or create provider adapters.

See the updated [integration-layer architecture guide](../architecture/integration-layer.md) for the durable boundary and staff-mediated continuation.

## PostgreSQL acceptance

Acceptance ran against a disposable loopback PostgreSQL database with all **35 migrations** applied. No migration was added for Prompt 071-R. The expanded runtime suite passed **5/5 tests** and exercised:

- Synthetic webhook delivery through the existing Orders use case to one canonical persisted `DRAFT` Order, with mapping-derived scope, menu price, `SYSTEM` attribution, and external-event reference.
- Rejection of unauthorized placement, confirmation of a `DRAFT`, and KOT creation while the Order remains `DRAFT`.
- Authorized staff placement to `PLACED`, persisted user-attributed status history, and separate authorized KOT creation with a scoped `QUEUED` KOT/item.
- KOT replay returning the same KOT rather than creating duplicate work.
- Concurrent duplicate webhook deliveries converging on one canonical Order; incompatible payload reuse returns conflict.
- Simulated failure after the real Order commit but before event success, followed by retry reusing the same Order idempotency key and avoiding a duplicate Order.
- Invalid catalog input becoming terminal without creating an Order.

The callback used a synthetic test adapter. A mapping used by that callback was enabled directly in the disposable test database to exercise ingress; this was not production activation and had no configured credentials. No real provider connection or signature compatibility is claimed.

## Authenticated browser acceptance

The compiled production PWA was served on loopback alongside the explicitly injected synthetic API runtime. The browser used a synthetic authenticated operator; no password, token, or credential values are included here.

| Check | Result |
|---|---|
| Load aggregator operations for the selected restaurant | Passed; the mapping workspace rendered and the event workspace was available to the authorized role. |
| Create mapping | Passed; a unique Zomato mapping was created disabled and scoped to the selected outlet. The UI displayed success and showed no credential configured. |
| Update and reload mapping metadata | Passed; changing connection mode to `PRODUCTION` persisted after refresh. The mapping remained disabled and showed activation blocked while readiness was `CONTRACT_PENDING`. |
| Retry external event | Passed; the synthetic `browser-ui-retry-071r` event became eligible, the UI retry completed as `SUCCEEDED` at attempt 2, and an Order reference was displayed. |
| Switch restaurant context | Passed; the second authorized restaurant showed no mappings or events from the first restaurant. Switching back restored the original mapping/event data. |
| Logout and protected-route handling | Passed; sign-out returned to login, and navigating unauthenticated to the aggregator route redirected to login with the requested route as the return URL. |
| Restricted-role interactive browser login | Not performed; the database-backed runtime authorization negatives are covered by the PostgreSQL suite, but no restricted-user interactive browser session was established. |

A console message, `Failed to load resource: 504 (Gateway Timeout)`, appeared during navigation/reload. The app rendered and the relevant API responses and acceptance actions succeeded. A response observer during the final reload captured no corresponding HTTP 5xx response, so the source remains unresolved and the browser console is not described as clean.

## Security and product boundaries

- The route and API remain capability-protected. PostgreSQL runtime coverage includes unauthorized Orders/Kitchen actions and aggregator capability checks.
- Aggregator Orders remain `DRAFT` until an authorized operator places them; the integration does not auto-accept or directly persist Kitchen work.
- The UI exposes neither credential values nor activation controls. No live connectivity is configured; Zomato and Swiggy remain `CONTRACT_PENDING`.
- The browser retry exercises only the synthetic runtime harness. It is not evidence of live provider delivery, official signature/replay behavior, or exactly-once delivery.
- No synthetic passwords, access tokens, database credentials, or secret values are recorded in this report.

## Validation

| Validation | Result |
|---|---|
| PostgreSQL aggregator lifecycle/runtime suite | **5 passed**, 0 failed; all 35 migrations applied |
| Focused server regressions (aggregator webhook/retry, Orders, Kitchen) | **27 passed**, 0 failed; 4 suites |
| Focused Angular aggregator API service tests | **2 passed**, 0 failed |
| `git diff --check` | Passed; only existing working-copy line-ending notices |
| Full backend/client suites and fresh production builds | Not rerun for this closure; browser acceptance used the existing compiled PWA artifact |

## Cleanup and scope

After acceptance, the API and static-server processes were stopped using their exact process IDs, and their loopback listeners were confirmed closed. The disposable database owner (`postgres`), its Prompt 071-R disposal comment, and zero active sessions were verified before dropping it. A follow-up catalog query confirmed the database is absent. No broad process termination or forced database drop was used.

Prompt 071-R changed the PostgreSQL runtime acceptance test, updated the integration architecture guide with the verified staff-mediated lifecycle, and added this report. The pre-existing dirty worktree was preserved. Stop at this boundary; do not begin Prompt 072.
