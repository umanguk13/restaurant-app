# Prompt 093 — Core Application Completion Audit

## Final status

**CORE_AUDIT_COMPLETE_READY_FOR_IMPLEMENTATION**

The read-only-first audit and documentation deliverables are complete. The core application is **not** declared release-ready: important administration/access/settings/workforce workflows remain incomplete, and the current combined build failed while Angular attempted to retrieve a remote font. The next implementation work can proceed independently of aggregator approval. The organizational aggregator gate remains `PHASE_A_BLOCKED`.

## Repository state and safeguards

- Repository revision inspected: `c71413f`.
- The worktree was already extensively dirty, with pre-existing tracked modifications and many untracked files, including source, test, documentation, and generated/runtime artifacts.
- No unrelated existing work was edited, staged, committed, reset, cleaned, or stashed. No migrations, runtime fixtures, destructive database operations, or external partner requests were performed.
- This task added only this report and the [core completion roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md). Application source and tests were not changed.
- The roadmap is a new canonical document at the requested path; no equivalent core completion roadmap existed at initial inspection.

## Evidence inspected

### Existing reports and product evidence

- Prior technical/aggregator: [Prompt 088 runtime corrections](PROMPT-088-RUNTIME-HARNESS-CORRECTIONS-FINAL.md); [Prompt 091 backlog](PROMPT-091-INTERNAL-AGGREGATOR-BACKLOG-FINAL.md); [Prompt 092 observability final](PROMPT-092-EVENT-LEDGER-OBSERVABILITY-FINAL.md); [aggregator decision register](../integrations/zomato/DECISION-AND-DEPENDENCY-REGISTER.md).
- POS/Orders/Kitchen: [Prompt 054-R](PROMPT-054-R-FINAL.md); [Prompt 055](PROMPT-055-KITCHEN-KDS-OPERATIONS-FINAL.md).
- Inventory, Procurement, and recipes: [Prompt 057](PROMPT-057-INVENTORY-PROCUREMENT-INTEGRATION-FINAL.md); [Prompt 058-R4](PROMPT-058-R4-FINAL-INVENTORY-PROCUREMENT-ACCEPTANCE.md); [Prompt 059](PROMPT-059-FINAL-INVENTORY-REPLENISHMENT.md); [Prompt 060](PROMPT-060-FINAL-RECIPE-BOM-FOUNDATION.md); [Prompt 061-R](PROMPT-061-R-FINAL.md); [Prompt 062](PROMPT-062-FINAL-INVENTORY-CONSUMPTION-REVERSAL.md); [Prompt 063](PROMPT-063-FINAL-COMPLETED-ORDER-VOID-INVENTORY-REVERSAL.md); [Prompt 067](PROMPT-067-INVENTORY-PROCUREMENT-WORKSPACE-FINAL.md).
- Payments, CRM, reporting, and workforce: [Prompt 064](PROMPT-064-ORDER-VOID-PAYMENTS-INTEGRATION-FINAL.md); [Prompt 065](PROMPT-065-PAYMENTS-WORKSPACE-INTEGRATION-FINAL.md); [Prompt 066](PROMPT-066-CUSTOMER-CRM-WORKSPACE-INTEGRATION-FINAL.md); [Prompt 068](PROMPT-068-REPORTS-ANALYTICS-WORKSPACE-FINAL.md); [Prompt 069-R](PROMPT-069-R-WORKFORCE-CLOSURE-FINAL.md).
- UI boundaries and architecture: [settings UX foundation](../settings-configuration-ux.md); [users/roles UX foundation](../users-roles-permissions-ux.md); [workforce audit](../architecture/workforce-staff-workspace-audit.md); [reporting audit](../architecture/reports-analytics-workspace-audit.md); [Prompt 001 Angular audit](../prompts/prompt-001-angular-ui-audit.md); [Prompt 002 shell architecture](../prompts/prompt-002-restaurant-platform-ux-architecture.md).

### Current implementation and test surfaces

Inspected current routes/components/services and backend code for auth and authorization, tenancy/context, shell navigation, catalog, POS/Orders, KOT/Kitchen, Inventory/Procurement, recipe consumption and reversal, payments/refunds, Customers, Reporting, Workforce, restaurant administration, settings, API validation/audit, Sequelize/migrations, CI, and runtime harness configuration. Representative current test surfaces include [POS/Orders PostgreSQL runtime tests](../../server/tests/integration/pos-orders.postgres.runtime.test.ts), [inventory consumption PostgreSQL runtime tests](../../server/tests/integration/inventory-order-consumption.postgres.runtime.test.ts), [Procurement route tests](../../server/tests/integration/procurement.routes.test.ts), [payments PostgreSQL runtime tests](../../server/tests/integration/payments.postgres.runtime.test.ts), [Customer PostgreSQL runtime tests](../../server/tests/integration/customers.postgres.runtime.test.ts), [Reporting PostgreSQL runtime tests](../../server/tests/integration/reporting.postgres.runtime.test.ts), [Workforce PostgreSQL runtime tests](../../server/tests/integration/workforce.postgres.runtime.test.ts), and focused Angular suites for [POS](../../client/src/app/features/pos/pos.component.spec.ts), [KDS](../../client/src/app/features/kitchen/kitchen.component.spec.ts), [Inventory](../../client/src/app/features/inventory/inventory.component.spec.ts), [Procurement](../../client/src/app/features/procurement/procurement-crud.component.spec.ts), [Reporting](../../client/src/app/features/analytics/analytics.component.spec.ts), and [Workforce](../../client/src/app/features/workforce/workforce.component.spec.ts). Key implementation references are listed in the roadmap’s module table; examples include [app routes](../../client/src/app/app.routes.ts), [POS](../../client/src/app/features/pos/pos.component.ts), [Orders use cases](../../server/src/modules/orders/application/use-cases.ts), [catalog routes](../../server/src/modules/catalog/presentation/routes.ts), [authorization middleware](../../server/src/modules/authorization/presentation/middleware.ts), [migration runner](../../server/src/infrastructure/database/migrate.ts), and [CI](../../.github/workflows/ci.yml).

## Module status summary

The roadmap assigns one required status per module. Summary:

| Status | Count |
|---|---:|
| `COMPLETE_VERIFIED` | 4 |
| `PARTIALLY_IMPLEMENTED` | 12 |
| `IMPLEMENTED_NOT_RUNTIME_VERIFIED` | 0 |
| `MISSING` | 1 |
| `BLOCKED_BY_DEPENDENCY` | 0 |
| `INSUFFICIENT_EVIDENCE` | 1 |
| **Total audited module rows** | **18** |

The four bounded, verified modules are POS/Orders, Kitchen/KOT, supported Reporting, and migration/transaction foundations. The one `MISSING` row is persistent Settings/configuration. The shell/CUBA theme row is `INSUFFICIENT_EVIDENCE`; prior evidence establishes an Angular shell, not a CUBA theme integration. No status implies every conceivable feature is present.

## Critical workflow findings

- **Order → kitchen:** historical browser and PostgreSQL evidence verifies the supported API-backed POS → placed Order → KOT → KDS lifecycle and outlet isolation. KOT push publishing is not implemented; refresh/reconciliation is current behavior.
- **Inventory/procurement:** historical disposable runtime evidence verifies receipt posting/cancellation, stock/cost movements, reconciliation, and idempotency. Prompt 067 remains partial; the complete current authenticated browser journey and some inventory list/detail affordances remain open.
- **Recipe consumption/reversal:** historical runtime evidence verifies consumption on the eligible Order completion transition, immutable recipe snapshots, rollback/concurrency handling, and completed-order void/reversal. It does not establish every recipe-authoring workflow.
- **Payments:** API-backed local/manual payment and refund records have prior acceptance. A locally processed refund is not external settlement; no gateway, settlement, or reconciliation worker is claimed.
- **Customer/reporting:** supported Customer CRUD/address/order-history and the bounded Reporting contract have prior acceptance. Loyalty remains a placeholder; reports do not include uncontracted exports/trends. The customer route’s restaurant scope can conflict with shell navigation at selected outlet scope.
- **Workforce:** staff and outlet assignment workflows are integrated; scheduling, attendance, availability, leave/calendar, performance, catalog management, and workforce audit UI are not.

All evidence limitations and source references are in the [roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md).

## Core blockers versus aggregator-only blockers

### Core application

- Restaurant/outlet administration and menu administration currently include mock/local state rather than persistent canonical workflows.
- User/role management is mock-backed although backend authorization is authoritative; visible edits do not change grants.
- Settings have no verified persistence/API contract.
- Workforce frontend covers only staff and assignments despite wider backend contracts.
- Procurement/inventory full authenticated browser closure remains partial.
- Customer navigation at outlet scope can be hidden despite restaurant-scoped route access.
- Current Angular build depends on remote Google Fonts retrieval and failed under the current network condition.
- Production deployment, current dependency/security posture, and full release readiness are not established.

### Aggregator-only

D-00, D-22, D-21, D-23, D-24, partner contract, eligibility, sandbox, credentials, certification, and provider activation remain governed by the [canonical decision/dependency register](../integrations/zomato/DECISION-AND-DEPENDENCY-REGISTER.md). They are not dependencies for unrelated core application work. No approval or decision status was changed.

## Prioritized backlog and next task

The roadmap contains 11 items with impact, exact current gap, high-level change, dependencies, proposed acceptance criteria, test requirements, and core-release-blocking classification. No confirmed P0 was invented from incomplete or historical evidence.

The first recommended implementation task is **CORE-01: make restaurant/outlet administration persistent and API-backed**. Subsequent recommended near-term tasks are CORE-02 catalog administration, CORE-03 user/role administration, CORE-05 full Procurement browser acceptance, and CORE-07 a network-independent build. These are core tasks and do not require aggregator authorization.

## Build/test evidence and limitations

| Validation | Result |
|---|---|
| Current Angular headless tests | **Passed: 167 tests, 0 failed.** ChromeHeadless emitted process-shutdown warnings after the successful test summary; the test command exited successfully. |
| Current `npm run build` | **Failed before backend build completion:** Angular could not inline `https://fonts.googleapis.com/css2?family=Inter...` because `getaddrinfo ENOTFOUND fonts.googleapis.com`. This demonstrates a current network-dependent build blocker; it is not a code compilation pass. |
| Current backend `npm run server:test` | **Passed: 83 suites and 281 tests; 25 suites and 192 tests skipped by existing gates; 0 failures.** |
| Historical guarded PostgreSQL runtime | Prompt 088 reported 12/12 tests passed, zero failures/skips, 36 migrations applied, and migration 036 down/preservation/reapply accepted in its disposable test. This is historical technical evidence only, not an audit-run migration or partner acceptance. |
| Current Prompt 093 migrations/runtime fixtures | Not run, as required. |
| Current production deployment | Not verified. |

Older reports’ vulnerability counts are historical only; no current dependency audit was run. No SLO, uptime, staffing, or operational response commitment is inferred.

## Files and validation

- Created [CORE-APPLICATION-COMPLETION-ROADMAP.md](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md).
- Created this Prompt 093 final report.
- No application source, tests, migrations, runtime fixtures, or configuration were changed.
- Validation required by Prompt 093: `git diff --check` passed (with existing LF-to-CRLF warnings in three modified client files); repository-relative links in both new documents validated; claims and status counts reconciled; worktree review confirmed no application behavior changes were made by this task. Existing modifications and untracked source/test trees were left untouched.

## Organizational gate

The organizational aggregator gate remains **`PHASE_A_BLOCKED`**. Core application work is independent and may proceed under its own review and approval process.
