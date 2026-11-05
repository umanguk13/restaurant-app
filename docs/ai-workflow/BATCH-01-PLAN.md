# Batch 01 application-development plan template

**State:** `NOT_STARTED` / **Execution authority:** none.
**Batch size:** exactly **10** distinct future implementation prompts.
**ChatGPT plan review:** `PENDING` (date/reference not supplied).
**User plan approval:** `PENDING` (approver/date/reference not supplied).

This is a planning template, not ten approved feature prompts. Prompt 096 does not start Prompt 097. Historical Prompts 093-096 are tracked separately and do not count toward these 10 slots.

## Evidence to review before approval

- [Current core roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md)
- [093 audit](../implementation-reports/PROMPT-093-CORE-APPLICATION-COMPLETION-AUDIT-FINAL.md)
- [094 admin implementation](../implementation-reports/PROMPT-094-RESTAURANT-OUTLET-ADMIN-FINAL.md)
- [095 runtime acceptance](../implementation-reports/PROMPT-095-RESTAURANT-OUTLET-RUNTIME-ACCEPTANCE-FINAL.md)
- [Tracker and closure gate](BATCH-TRACKER.md)

Prompt 095 is present and inspected: its reported status is `RESTAURANT_OUTLET_RUNTIME_ACCEPTANCE_PARTIAL`. It reports 9 isolated PostgreSQL tests passing with zero failures/skips, but no authenticated browser acceptance. CORE-01 is still partially implemented. The latest report must inform any proposed browser-acceptance follow-up; it does not authorize catalog work or prove browser readiness. Reconcile older roadmap observations with newer evidence before planning any feature.

## Exactly 10 slots (definitions pending)

Provisional numbers must be checked against actual prompt files before assignment. Each approved definition must name an exact prompt path and report path; placeholders below are not broken links or claims that files exist.

| Slot | Provisional prompt | Title / objective | Dependencies / exclusions | Acceptance and required evidence | Prompt / report paths | Decision |
|---|---|---|---|---|---|---|
| 01 | 097 | Pending; consider CORE-01 browser gap during review only | Pending approval; no implementation here | Pending approved criteria | Not assigned | NOT_STARTED |
| 02 | 098 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |
| 03 | 099 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |
| 04 | 100 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |
| 05 | 101 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |
| 06 | 102 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |
| 07 | 103 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |
| 08 | 104 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |
| 09 | 105 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |
| 10 | 106 | Pending | Prior review and approved scope | Pending | Not assigned | NOT_STARTED |

## Approval and change control

ChatGPT and the user must review and approve the batch plan before implementation begins. Approving a rolling-definition plan permits later definitions to be proposed, not executed: each slot still needs its exact scope, prerequisite checks, acceptance criteria, paths, and explicit user approval before its invocation.

Record substantive plan changes and renewed approvals here; do not silently swap completed slots, renumber reports, or add an eleventh prompt. Repairs remain attached to their original slot unless a user-approved replan defines another distinct task.

## Closure summary template (not yet produced)

After **10/10 attributable ChatGPT reviews**, create a summary at an explicitly approved path and link it in the tracker. Include:

- Each slot's report, execution result, review/acceptance decision, and provenance.
- Actual evidence separated by unit, integration, PostgreSQL, browser, builds, and manual checks; failures/skips/limitations.
- Roadmap changes, unresolved blockers, and explicit accepted deferrals.
- Human decision: `PENDING` / `APPROVED` / `REJECTED`, with approver/date/reference.

**Mandatory stop:** do not plan the next batch of 10 until explicit human batch-closure approval is recorded. Do not implement a next-batch task without its separately approved plan and exact prompt.
