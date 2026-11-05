# Prompt 096 - AI Workflow Bootstrap

## Final status

**`AI_WORKFLOW_BOOTSTRAP_COMPLETE`**

The repository workflow files are in place: persistent coding instructions, one-prompt execution and audit templates, evidence/report conventions, exactly 10 future batch slots, and mandatory human batch-closure approval before planning another batch. This completes the bounded bootstrap, not an application feature or an approved future batch.

## Initial repository state and inspection

- Branch: `main`.
- Revision: `c71413f7644e1110b88be69b92ea6415c8b63a53`.
- Worktree: extensively dirty before this task, with modified tracked application/configuration files and untracked source, tests, documentation, infrastructure, and scripts. Staging was empty.
- Existing repository `AGENTS.md`, `.github/copilot-instructions.md`, `.github/instructions/`, `.github/prompts/`, and `.vscode/` were absent at inspection. No competing repository-wide AI instruction file was added.
- Read the actual [093 audit](PROMPT-093-CORE-APPLICATION-COMPLETION-AUDIT-FINAL.md), [094 report](PROMPT-094-RESTAURANT-OUTLET-ADMIN-FINAL.md), [095 report](PROMPT-095-RESTAURANT-OUTLET-RUNTIME-ACCEPTANCE-FINAL.md), and [current roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md). Prompt 095 genuinely exists: it reports 9 isolated PostgreSQL tests passed, zero failures/skips, and pending browser acceptance. These are historical report results, not runtime checks rerun here.
- Prompt 094's actual report status is `PARTIALLY_IMPLEMENTED`; the tracker quotes that rather than replacing it with a later summary's label.
- Inspected existing prompt/report naming, prompt-log conventions, package scripts, customization guidance, installed editor metadata, and official VS Code prompt-file documentation.
- VS Code: 1.142.0; built-in Copilot package: 0.71.0. Local metadata confirmed agent support; the exact invocation/frontmatter conventions were corroborated by the official documentation, not by a successful interactive Chat invocation.

## Files created

1. [Repository instructions](../../.github/copilot-instructions.md): architecture, scope, worktree preservation, runtime/evidence rules, one-prompt stop, and aggregator restrictions.
2. [Execution prompt](../../.github/prompts/execute-implementation-prompt.prompt.md): requires exact prompt/report/approval inputs, plan and criteria, scoped implementation/testing, diff review, report, and stop.
3. [Audit prompt](../../.github/prompts/audit-implementation-report.prompt.md): report-to-source evidence matrix and six dispositions; no automatic application fixes or approval writes.
4. [Workflow README](../ai-workflow/README.md): operating procedure, invocation, final-report sections, controlled states, exactly-10 review loop, human checkpoint, and automation assessment.
5. [Batch tracker](../ai-workflow/BATCH-TRACKER.md): actual 093-095 report history plus this bootstrap, separately from exactly 10 future application slots. No prompt is marked accepted or ChatGPT-reviewed without attributable evidence.
6. [Batch 01 plan template](../ai-workflow/BATCH-01-PLAN.md): exactly 10 provisional slots (097-106); scope, paths, ChatGPT review, and user approval remain pending. No Prompt 097 implementation prompt was created or executed.
7. This report.

The existing roadmap and prior reports were read, not modified. The historical rows are evidence bookkeeping, not new audits or product acceptance.

## Invocation

In VS Code Copilot Chat, select Agent mode and invoke `/execute-implementation-prompt`, supplying:

```text
Target prompt file: <exact repository-relative path or identified attachment>
Target report path: <exact repository-relative final report path>
Approval reference: <actual approval for the task and its batch plan>
```

For audit-only work, invoke `/audit-implementation-report` with the exact report and originating prompt. Alternatively use `Ctrl+Shift+P` -> **Chat: Run Prompt**, or the prompt editor play button. Missing/ambiguous inputs require clarification; neither prompt guesses a number.

See the [complete procedure](../ai-workflow/README.md#invoke-the-reusable-prompts-in-vs-code) and [official prompt-file conventions](https://code.visualstudio.com/docs/agent-customization/prompt-files). The prompt files use only `description` and `agent: agent` frontmatter; no pinned model, dependencies, or custom tool restrictions.

## Validation commands and outcomes

- `git status --short`, `git branch --show-current`, `git rev-parse HEAD`, and `git diff --cached --stat` captured initial state; branch/revision above, empty staging.
- A local Node.js read-only inspection recorded SHA256 hashes of 1,054 existing repository files in session storage, excluding generated/local runtime directories. Preservation verification compares these files before/after; no source snapshot was committed.
- First ad hoc Node validation tried `require('yaml')` and exited 1 with `MODULE_NOT_FOUND`. No dependency was installed. The final checker instead validates the deliberately restricted two-scalar frontmatter syntax used here; it is not a general YAML parser.
- Final read-only Node validation (`PowerShell` single-quoted here-string piped to `node -`): **exit 0**. Checked all **7 Markdown files**, balanced fences, headings, final newlines and trailing whitespace; **40 relative links/anchors**; **2 restricted frontmatter documents**; exactly **10 rows in each batch table**. SHA256 comparison confirmed **1,054 pre-existing files unchanged**; enumeration confirmed exactly the **7 expected new files**, with staging empty. This is targeted structure validation, not a full Markdown/YAML linter.
- `git diff --check`: **exit 0**, no whitespace errors. Git emitted LF-to-CRLF advisories for three pre-existing client files; these are not failures. `git diff --cached --stat` produced no entries and `git status --short` retained the pre-existing dirty state plus workflow additions. Because task files are new/untracked, the direct checks above complement Git diff.
- No application tests, builds, database connections, migrations, fixtures, browser operations, or destructive runtime tests were run: this task changed only workflow Markdown.

## Implemented versus proposed automation

Implemented: discoverable Markdown prompt templates and repository instructions. These guide agent behavior; they are not deterministic enforcement, an automatic queue, or proof of successful slash-command invocation.

Proposed only: a dependency-free local Node checker/template generator with explicit prompt/report/batch inputs, unused output paths, read-only checking by default, no network/database/Git writes, and proposed tracker diffs rather than automatic approval. Inputs, outputs, safety limits, and required separate approval are in the [automation assessment](../ai-workflow/README.md#optional-automation-assessment-proposal-only). No reusable automation script, hook, CI job, external API, paid service, or credentials were added.

## Limitations and manual checkpoints

- The user must perform the editor prompt-discovery/invocation smoke check; interactive Copilot sign-in, slash-command visibility, and end-to-end template execution were not exercised.
- Prompt files do not synchronize ChatGPT conversation history with Copilot. The user must transfer the approved prompt, report, relevant evidence, and attributable reviews.
- ChatGPT reviews and human approvals must be explicitly recorded. Generating a report, Copilot self-auditing it, or filling 10 rows does not constitute acceptance.
- Batch 01 is not approved. All future definitions and exact target paths remain pending. Only the user can approve closure after all 10 reviews; planning the next batch must wait.
- CORE-01 browser acceptance remains outstanding according to Prompt 095. This bootstrap makes no new application readiness claim or aggregator approval.

## Scope preservation and next action

No business feature, application source/test, schema/migration, authentication/authorization policy, runtime infrastructure, or aggregator implementation was changed. Pre-existing uncommitted work was preserved. Nothing was staged, committed, pushed, reset, cleaned, or stashed.

Next: the user smoke-checks prompt discovery, shares the 095 report/current roadmap and this workflow with ChatGPT, and obtains review plus an explicit approved Batch 01 plan and first prompt before any further implementation. Stop here; do not begin Prompt 097.
