# Prompt 097 — Restaurant/Outlet Browser Acceptance Harness & Test Stabilization

## Final status

**PARTIAL**

- Expanded focused Angular administration tests are now stable and clean (`16/16` passed).
- CORE-01 remains partially accepted because authenticated browser acceptance is still unverified.
- Isolated PostgreSQL runtime re-validation in this prompt is **BLOCKED** by host Docker Linux engine unavailability.

## 1) Prompt identifier selection and collision resolution

Selected identifier: **PROMPT-097**.

Why this is unique in established workflow artifacts:

- Existing implementation reports include [PROMPT-096-AI-WORKFLOW-BOOTSTRAP-FINAL.md](./PROMPT-096-AI-WORKFLOW-BOOTSTRAP-FINAL.md) and [PROMPT-096-RESTAURANT-OUTLET-ACCEPTANCE-AND-SCOPE-BASELINE-FINAL.md](./PROMPT-096-RESTAURANT-OUTLET-ACCEPTANCE-AND-SCOPE-BASELINE-FINAL.md), confirming the historical 096 collision.
- Batch placeholder rows in [BATCH-TRACKER.md](../ai-workflow/BATCH-TRACKER.md) list “097 - Definition pending” and explicitly describe them as provisional placeholders, not saved/approved execution artifacts.
- No existing report or prompt file with realized Prompt 097 execution evidence was found; therefore 097 was available for this task.

## 2) Initial repository state and safeguards

- Initial branch: `main`
- Initial revision: `c71413f7644e1110b88be69b92ea6415c8b63a53`
- Worktree on entry: heavily dirty (many tracked modifications and untracked files/folders already present).
- Staging area on entry: empty.

Safeguards followed:

- Preserved all unrelated user changes.
- No reset/clean/stash/discard/stage/commit/push performed.
- Limited edits to focused test stabilization + roadmap/report updates.

## 3) Angular expanded suite stabilization

Targeted specs:

- [admin.component.spec.ts](../../client/src/app/features/admin/admin.component.spec.ts)
- [restaurant-outlet-admin-api.service.spec.ts](../../client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts)

### Evidence and root cause

Run 1 confirmed Karma/Chrome executed completely (no disconnect), but two detail-form assertions failed:

- `AdminComponent loads persisted restaurant details through the API`
- `AdminComponent loads persisted outlet details through the API`

The assertions already checked real form-control values (`HTMLInputElement.value`), not `textContent`. The failure was timing-related: assertion happened before `ngModel`-bound input values were stabilized in the fixture.

### Fix implemented

In [admin.component.spec.ts](../../client/src/app/features/admin/admin.component.spec.ts), both detail tests were converted to async and now await stabilization before value assertions:

- added `await fixture.whenStable();`
- followed by `fixture.detectChanges();`

Changed test locations:

- [loads persisted restaurant details through the API](../../client/src/app/features/admin/admin.component.spec.ts#L119)
- [loads persisted outlet details through the API](../../client/src/app/features/admin/admin.component.spec.ts#L149)

### Final focused Angular result

Command:

`npm test -- --watch=false --browsers=ChromeHeadless --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts`

Final run outcome:

- Exit code: **0**
- Browser: Chrome Headless 156.0.0.0 (Windows 10)
- Result: **16 SUCCESS, 0 FAILED**

## 4) Browser acceptance strategy assessment

### Existing harness/dependency inspection

Inspected project manifests/configuration and codebase for Playwright/Cypress/WebDriver/Puppeteer harnesses and reusable authenticated browser fixtures.

Result:

- No existing repository-managed Playwright/Cypress/WebDriver/Puppeteer dependency or committed authenticated E2E harness for this administration journey was identified.
- Existing test infrastructure is Angular/Karma component-level + backend Jest/integration tests.

### Safe strategy conclusion

The safe strategy remains: run browser acceptance only on a uniquely owned disposable environment with private DB networking and real auth, reusing Prompt 085 safety model where possible.

In this prompt, safe execution prerequisites were not met (see blocker below), so browser acceptance remains **NOT RUN** rather than forcing unsafe/shared-environment execution.

## 5) Minimum viable authenticated browser path implementation

Status: **NOT IMPLEMENTED / BLOCKED**

Reason:

- Disposable runtime provisioning was unavailable in this environment (`dockerDesktopLinuxEngine` pipe missing), so API+DB isolation for safe authenticated browser execution could not be established.
- Per safeguards, no authentication bypass, shared DB fallback, or publicly exposed DB workaround was introduced.

## 6) PostgreSQL isolation and cleanup verification

Attempted command:

`.\scripts\run-prompt085-runtime.ps1 -Execute -AuthContext`

Outcome:

- Exit code: **1**
- Blocker before provisioning/migration/test execution:
  - `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine`
  - script refused to proceed: `Cannot verify container resource ... refusing to treat an inspection failure as absence.`

Implications:

- No disposable DB was provisioned in this prompt.
- No migrations or runtime fixtures executed in this prompt.
- No cleanup actions were needed because resources were never created.

Historical context (not rerun evidence in this prompt):

- [PROMPT-095-RESTAURANT-OUTLET-RUNTIME-ACCEPTANCE-FINAL.md](./PROMPT-095-RESTAURANT-OUTLET-RUNTIME-ACCEPTANCE-FINAL.md) and [PROMPT-096-RESTAURANT-OUTLET-ACCEPTANCE-AND-SCOPE-BASELINE-FINAL.md](./PROMPT-096-RESTAURANT-OUTLET-ACCEPTANCE-AND-SCOPE-BASELINE-FINAL.md) contain prior isolated PostgreSQL pass evidence.

## 7) CORE roadmap update

Updated [CORE-APPLICATION-COMPLETION-ROADMAP.md](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md) to reflect Prompt 097 evidence:

- CORE-01 row now records clean expanded focused Angular pass (`16/16`) after fixture-stabilized detail assertions.
- CORE release checklist now reflects:
  - Angular automated regression: focused expanded suite passed in Prompt 097.
  - Current database-free backend/frontend regression: updated Prompt 097 counts.
  - Isolated disposable runtime: Prompt 097 attempt blocked by Docker engine availability.

CORE-01 remains **partially accepted** because authenticated browser acceptance is still outstanding.

## 8) Regression verification commands and results (this prompt)

### A) Expanded focused Angular tests

1. `npm test -- --watch=false --browsers=ChromeHeadless --include=client/src/app/features/admin/admin.component.spec.ts --include=client/src/app/features/admin/restaurant-outlet-admin-api.service.spec.ts`
   - Exit **1**, **14 passed / 2 failed** (pre-fix timing failures in detail form value assertions)
2. Same command after stabilization fix
   - Exit **0**, **16 passed / 0 failed**

### B) Relevant backend tenancy/API tests

`npm run server:test -- --runTestsByPath server/tests/unit/tenancy.use-cases.test.ts server/tests/unit/restaurant-admin.validation.test.ts server/tests/unit/restaurant-admin.use-cases.test.ts server/tests/integration/tenancy.routes.test.ts server/tests/integration/restaurant-admin.routes.test.ts server/tests/integration/auth-context.postgres.runtime.test.ts`

- Exit **0**
- Suites: **5 passed, 1 skipped**
- Tests: **19 passed, 9 skipped**
- Skipped suite is runtime-gated PostgreSQL auth-context test (expected without runtime env gate).

### C) Isolated PostgreSQL runtime acceptance

`.\scripts\run-prompt085-runtime.ps1 -Execute -AuthContext`

- Exit **1**
- **BLOCKED** by Docker Linux engine unavailability (details above).

### D) Backend TypeScript/spec type-check

`npx tsc -p server/tsconfig.spec.json --noEmit`

- Exit **0**

### E) Backend build

`npm run server:build`

- Exit **0**

### F) Frontend build

`npm run build:client`

- Exit **0**
- Existing warnings remained (initial bundle budget and some component style budgets).

### G) Diff whitespace check

`git diff --check`

- Exit **0**
- Output included pre-existing LF→CRLF warnings on unrelated tracked files; no diff-whitespace errors reported.

## 9) Browser acceptance matrix for this prompt

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Authorized user can authenticate and reach administration | NOT RUN | Browser harness not executed due runtime blocker. |
| 2 | Restaurant/outlet lists show API-backed records | NOT RUN | Browser harness not executed. |
| 3 | Detail forms show persisted values | PARTIAL (component level) | Focused Angular component tests pass; browser path not run. |
| 4 | Valid creation persists after navigation/reload | NOT RUN | Browser harness not executed. |
| 5 | Valid update persists after reload | NOT RUN | Browser harness not executed. |
| 6 | Pagination changes displayed records/totals | PARTIAL (component level) | Focused Angular component tests pass; browser path not run. |
| 7 | Empty successful result shows empty state | PARTIAL (component level) | Covered by component tests. |
| 8 | API errors show error state (not fake empty state) | PARTIAL (component level) | Covered by component tests. |
| 9 | Invalid input validation feedback | NOT RUN | Browser harness not executed. |
| 10 | Unauthorized access denied | NOT RUN (browser), PARTIAL (API) | Backend tests cover authorization at API layer; browser not run. |
| 11 | Context switching avoids tenant/workspace leakage | NOT RUN (browser), PARTIAL (API) | Backend tenancy tests cover scoping; browser not run. |
| 12 | Parent relationships and audit records persist | NOT RUN in this prompt runtime | Runtime rerun blocked this prompt; historical prior prompt evidence exists. |

## 10) Files changed and rationale

- [admin.component.spec.ts](../../client/src/app/features/admin/admin.component.spec.ts)  
  Stabilized detail-form assertions by waiting for fixture/model synchronization before checking input `.value`.
- [CORE-APPLICATION-COMPLETION-ROADMAP.md](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md)  
  Updated CORE-01 and regression checklist entries to reflect Prompt 097 evidence and blockers accurately.
- [PROMPT-097-RESTAURANT-OUTLET-BROWSER-ACCEPTANCE-FINAL.md](./PROMPT-097-RESTAURANT-OUTLET-BROWSER-ACCEPTANCE-FINAL.md)  
  This final report.

## 11) Remaining limitations and reproducible blockers

1. **Authenticated browser acceptance remains unverified** (no safe runnable disposable environment in this prompt).
2. **Prompt 085 runtime rerun blocked** by Docker Linux engine pipe availability on host.
3. **CORE-01 cannot be marked fully accepted** until authenticated browser acceptance is executed successfully in isolated environment.

## 12) Recommended next prompt

Next prompt should be dedicated to:

1. Restoring disposable runtime prerequisites (Docker Linux engine availability).
2. Implementing/executing a minimal authenticated browser harness on private disposable infrastructure (no DB port exposure, real auth, synthetic least-privilege fixtures).
3. Completing the full CORE-01 browser acceptance matrix and rerunning Prompt 085 auth-context runtime acceptance in the same isolated session.

