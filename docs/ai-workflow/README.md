# ChatGPT + VS Code Copilot workflow

## Roles and boundaries

ChatGPT plans/reviews; the user approves scope and transfers artifacts; Copilot executes one approved prompt in VS Code. Prompt files standardize instructions but **do not transfer or synchronize ChatGPT conversation history**. Save/provide every relevant prompt, report, review, and approval explicitly. No external API, credential store, paid service, automation script, or conversation-sync integration is installed by this bootstrap.

Preserve Angular/current CUBA-inspired styling, Express/TypeScript, PostgreSQL/Sequelize, Clean Architecture, and Organization -> Workspace -> Restaurant -> Outlet scoping. Do not introduce NestJS or TypeORM. Aggregator work remains separately authorized.

Canonical records:

- [Core roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md)
- [Batch tracker](BATCH-TRACKER.md)
- [First batch plan](BATCH-01-PLAN.md)
- [Implementation reports](../implementation-reports/)
- [Repository instructions](../../.github/copilot-instructions.md)

## One prompt at a time

1. Supply ChatGPT the current roadmap, latest report, unresolved findings, and batch state. ChatGPT defines the next bounded implementation prompt: objective, exact inputs/report path, scope/exclusions, prerequisites, acceptance criteria, validation, safety, and stop conditions.
2. The user reviews/approves the prompt and saves it under the existing [prompt directory](../prompts/) or attaches the exact text in VS Code. Reuse the next verified unused number and naming style, for example `prompt-NNN-short-title.md`. Never overwrite an existing prompt. Keep provided read-only attachments unchanged.
3. In VS Code, run the execution prompt below in Agent mode with the exact target prompt and report path plus approval reference. Copilot inspects, plans, implements, validates, creates a report, and stops.
4. Record `REPORT_READY`, `BLOCKED`, or `FAILED` in the existing tracker row based on actual outcome. A report is not approval.
5. The user shares the report, originating prompt, relevant diffs/source/tests, actual logs/results, and outstanding limitations with ChatGPT. Redact credentials/customer data. A report alone may be insufficient evidence.
6. ChatGPT reviews the acceptance evidence and returns a dated review decision. Record the supplied review text/reference in the tracker. Never label a Copilot self-audit as ChatGPT review. Generate a follow-up/next prompt only after the review and user approval, respecting dependencies.
7. Repeat until **exactly 10 distinct prompt slots** in the approved batch have reports and attributable ChatGPT reviews. Repair/re-review of the same prompt stays in its existing slot; it does not silently add an eleventh prompt. If a repair requires a new independently numbered scope, replan the batch with the user before execution.
8. Produce a batch summary: all 10 outcomes, tests by evidence type, failures/skips, unresolved blockers, roadmap changes, acceptance/defer decisions, and proposed follow-ups. Record its actual path/reference in the tracker.
9. **Stop for explicit human batch-closure approval.** Record approver, date, attributable approval reference/text, and any accepted deferrals. Only then may ChatGPT plan the next batch of exactly 10. That next plan also needs ChatGPT review and user approval before its first task starts. No automatic continuation.

Blocked/failed prompts do not disappear from the count. Ten reviews trigger a summary, not automatic acceptance. The user may approve closure with documented unresolved work; that does not mark the work complete.

## Invoke the reusable prompts in VS Code

Installed environment inspected for this bootstrap: VS Code **1.142.0**, with built-in Copilot **0.71.0**. Workspace prompt location and invocation follow the [official VS Code prompt-file documentation](https://code.visualstudio.com/docs/agent-customization/prompt-files). The files use only `description` and `agent: agent` YAML frontmatter; they do not pin models or extension-specific tools.

1. Open the repository root in VS Code and open Copilot Chat. Ensure your Copilot sign-in and Agent mode are available.
2. Type `/execute-implementation-prompt` (or type `/` and select it). Supply, for example:

   ```text
   Target prompt file: <exact repository-relative prompt path>
   Target report path: <exact repository-relative report path>
   Approval reference: <actual user approval and approved batch reference>
   ```

   Replace all placeholders before sending. Attach the actual files/context if necessary. The prompt asks rather than guessing missing identifiers.
3. To audit a report, type `/audit-implementation-report` and provide the exact originating prompt and report. This invocation performs an audit only; it must not fix application code or mark human acceptance.
4. Alternative: `Ctrl+Shift+P` -> **Chat: Run Prompt** -> select the prompt file. Or open the relevant `.prompt.md` file and use the editor title-area play button; supply required inputs in the chat.

If discovery fails, ensure this workspace is trusted and `.github/prompts` is enabled in your VS Code prompt-file configuration; use the command/editor method and consult the official documentation. Do not silently install extensions or change user-wide settings. File/frontmatter conventions were checked; an interactive slash-command execution was **not** exercised during bootstrap. UI visibility/sign-in remains a user smoke check, not a claimed successful execution.

## Evidence and tracker states

Execution status vocabulary:

| Status | Meaning |
|---|---|
| `NOT_STARTED` | No execution begun; may still await plan/approval |
| `IN_PROGRESS` | One explicitly approved prompt is active |
| `REPORT_READY` | Final report exists; review/acceptance may still be pending |
| `CHATGPT_REVIEWED` | Actual ChatGPT review reference is recorded; not necessarily accepted |
| `BLOCKED` | Named prerequisite prevents execution/completion |
| `FAILED` | Execution/acceptance failed; retain evidence |
| `ACCEPTED` | Criteria accepted with attributable review and user acceptance evidence |

Keep report outcome separate from workflow status. An implementation can have a partial result and still be `REPORT_READY`. Acceptance decisions: `PENDING`, `ACCEPTED`, `CHANGES_REQUIRED`, or `DEFERRED`. Review decisions: `PENDING`, `ACCEPT`, `CHANGES_REQUIRED`, `BLOCKED`, or `INSUFFICIENT_EVIDENCE`. Approval: `PENDING`, `APPROVED`, or `REJECTED`, with actor/date/reference required for non-pending values.

Never mark `ACCEPTED` just because Copilot generated a report. Use the originating prompt's exact final-status vocabulary; audit dispositions do not replace it.

## Final report structure

Use `docs/implementation-reports/PROMPT-NNN-SHORT-TITLE-FINAL.md`, with the exact requested path taking precedence. Include:

1. Final status (exactly one allowed by the originating prompt).
2. Initial branch/revision/worktree/staging and preservation safeguards.
3. Objective, exclusions, inspected evidence, and requirement-by-requirement outcome.
4. Files changed and reasons, including new/untracked files.
5. Exact commands, environment, exit results and evidence locations; passed/failed/skipped counts, or `NOT_RUN` with reason. Separate unit, integration/HTTP, PostgreSQL runtime, authenticated browser, build/type-check, and manual evidence.
6. Database identity/isolation, migrations, and resource cleanup when authorized/relevant; otherwise explicitly not applicable.
7. Failures, limitations, unresolved decisions/blockers, and remaining acceptance.
8. Roadmap/tracker changes justified by evidence, recommended next action, and explicit stop.

Do not log secrets or customer/payment details. Report historical evidence with provenance rather than claiming it was rerun. Apply more specific sections/statuses required by the target prompt.

## Optional automation assessment (proposal only)

Current tooling supports local Node.js and PowerShell without adding dependencies; existing npm scripts cover Angular tests/builds, backend Jest/builds, and configuration validation. A script name is not proof it works: verify runner configuration, selected tests, gates, and side effects before invoking. In particular, a migration alias is not a harmless general validation command.

Proposed future script, **not implemented or approved**: `scripts/ai-workflow-check.cjs`.

- Inputs: explicit repository-relative prompt/report paths, batch ID and slot, and an explicit read-only `check` or user-approved `draft` operation.
- Outputs: missing-file/required-heading diagnostics and nonzero exit on invalid evidence structure; optionally a new report/prompt skeleton at an explicitly supplied unused path. No inferred prompt number or overwritten file.
- Safe scope: local filesystem only, reject paths outside repository, no credentials/network/dependencies, no application/runtime/DB changes, no Git writes, no automatic acceptance or approval.
- Tracker updates would only be proposed diffs for user review, not invented review/approval transitions. Test/build execution would require explicit approved selectors; no automatic migrations, runtime gates, or generic arbitrary command runner.

Manual equivalents are adequate now: check files/sections/links, use existing commands appropriate to scope, and review tracker edits. Seek a separate approval before implementing the script. Hooks and CI enforcement are not configured; the batch checkpoint is a documented human process, not a technical lock.
