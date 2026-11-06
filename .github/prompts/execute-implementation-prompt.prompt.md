---
description: "Execute exactly one approved implementation prompt with evidence-backed validation and a final report."
agent: agent
---

Follow the [repository instructions](../copilot-instructions.md) and [workflow](../../docs/ai-workflow/README.md).

## Required inputs

The user must supply all of:

- `Target prompt file`: exact repository-relative file path, or explicitly identified attached prompt text.
- `Target report path`: exact repository-relative final Markdown report path.
- `Approval reference`: attributable user approval for this prompt and, for a batch task, its approved batch plan.

Read the supplied targets from the chat arguments/attachments. If a path, prompt identity, report path, or approval is missing, conflicting, ambiguous, or points to an existing report that would be overwritten, stop and ask the user. Never infer a numbered prompt from the latest report. Read-only prompt attachments must not be edited.

## Execution

1. Read the exact prompt and every referenced report. Inspect current source/tests/contracts and the [roadmap](../../docs/restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md). If referenced evidence is missing, report it and resolve blocking prerequisites before editing.
2. Inspect Git status, branch, revision, staging, and relevant uncommitted changes. Preserve unrelated work. Check the [tracker](../../docs/ai-workflow/BATCH-TRACKER.md) and approved batch plan. Do not execute an unapproved batch or proceed past a closure gate.
3. State a bounded plan, explicit acceptance criteria, exclusions, and validation commands before editing. Identify any runtime/approval/environment prerequisite.
4. Implement only the requested scope, reusing existing architecture and helpers. Add/update directly relevant tests where implementation requires them. Do not implement business features during documentation-only tasks.
5. Execute relevant existing tests/builds safely; record each exact command, environment, exit result, passed/failed/skipped counts, and evidence location. Do not run migrations/fixtures without task authorization and a verified disposable database. Classify unit, integration, PostgreSQL, browser, build, and manual checks separately.
6. Review diff, scope, and `git diff --check`. Include new/untracked task files in content/whitespace review: ordinary Git diff may omit them. Verify unrelated work and sensitive data were preserved.
7. Write only the requested final report, using the prompt's required status vocabulary and [standard sections](../../docs/ai-workflow/README.md#final-report-structure). Explain unrun checks, failures, and remaining blockers. Do not substitute report generation for acceptance.
8. Update roadmap and the task's existing tracker row only with attributable evidence. Set `REPORT_READY`, `BLOCKED`, or `FAILED` as appropriate; leave ChatGPT review, acceptance, and user approval pending. Do not invent approvals.
9. Stop after this one prompt and report its final status and report path. Never start the next prompt, close a batch, stage, commit, or push automatically.
