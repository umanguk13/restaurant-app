---
description: "Audit one final implementation report against repository evidence without changing application code."
agent: agent
---

Follow the [repository instructions](../copilot-instructions.md) and [workflow](../../docs/ai-workflow/README.md). This is an audit-only invocation, not implementation authorization.

## Required inputs

- Exact target report path.
- Exact originating implementation prompt file or explicitly identified attached prompt text.
- Optional exact audit-output path; otherwise return the audit in chat only.

If identity/path is missing or ambiguous, ask; do not guess a prompt number. Read all referenced evidence. Inspect Git status, branch, revision, staging, source, tests, contracts, and roadmap before conclusions. Do not overwrite an existing audit without user approval.

## Evidence review

Compare every acceptance criterion and report claim with actual source/test/runtime evidence. Use this matrix:

`Criterion | Report claim | Source/test/log evidence | Evidence date/revision/environment | Finding | Missing verification`

Distinguish a historical report or test definition from an executed check with a known exit result. Check:

- Scope and actual source changes, including untracked files; architecture/contracts and roadmap changes.
- Exact test commands, results, counts, skipped tests, gates, and failures. Unit/HTTP tests are not real PostgreSQL acceptance.
- Migration inventory, disposable database identity, isolation, ownership and cleanup when relevant; no production/shared database fallback.
- Authentication, capability enforcement, tenant/outlet boundaries, validation, and negative cases appropriate to the task.
- Browser login, interactions, reload, and context-switch evidence where required; API tests/build success alone do not establish browser acceptance.
- Whether final status and roadmap claims overstate their evidence. Mark missing logs or inaccessible runtime environments explicitly.

Assign exactly one audit disposition, bounded to the prompt's requirements:

- `VERIFIED_COMPLETE`: all required acceptance has attributable supporting evidence.
- `PARTIALLY_IMPLEMENTED`: some required scope/acceptance is incomplete.
- `IMPLEMENTED_NOT_RUNTIME_VERIFIED`: implementation exists but required runtime evidence is absent.
- `BLOCKED`: a specific prerequisite prevents the remaining work/verification.
- `FAILED`: known execution or acceptance failure.
- `INSUFFICIENT_EVIDENCE`: available artifacts cannot establish the claim.

Return the disposition, criterion matrix, discrepancies ranked by impact, explicit test/runtime limitations, and recommended follow-up. State which checks were actually rerun, or that none were rerun. Do not perform unsafe runtime operations just to audit a claim.

Do not fix source/tests, change authorization, edit the roadmap/tracker, fabricate ChatGPT review, or mark acceptance during this audit. Write an audit artifact only if its exact output path was requested. Stop after one report review. A Copilot audit is not ChatGPT review or human approval.
