# Implementation documentation snapshot

This branch archives the implementation documentation present in the local
repository on 2026-11-05. It contains documentation, checked JSON/text evidence,
the existing workflow Markdown, and repository support files. It is not a
runnable application or a release-acceptance claim.

## Published code snapshots

| Branch | Verified commit | Contents |
| --- | --- | --- |
| [frontend](https://github.com/umanguk13/restaurant-app/tree/frontend) | `83c2edb734c78d27c7a0b44e83b268b3533fa81f` | Angular source, assets, tests, and shared build configuration |
| [backend](https://github.com/umanguk13/restaurant-app/tree/backend) | `717a530a6b3381763e8c0d364450727bab650f91` | Active Express/TypeScript source, Sequelize migrations, tests, and required support scripts |

The combined implementation branch and the code-only update to `main` are later
steps and have not been performed by this publication.

## Application structure

These application paths are described here, not copied into this branch:

```text
client/
  ngsw-config.json
  src/
    app/
      core/                 API, authentication, guards, tenant context
      features/             Restaurant administration and operational screens
      shared/               Shared Angular components
    assets/                 Local assets
    environments/           Frontend runtime configuration
server/
  src/
    config/                 Validated application configuration
    infrastructure/         PostgreSQL, Redis, OpenAPI, migrations
    middleware/             HTTP middleware
    modules/                Domain, application, infrastructure, presentation
    routes/                 Shared HTTP routes
    shared/                 Common backend contracts and helpers
    types/                  Backend type declarations
    app.ts
    server.ts
  tests/
    helpers/
    integration/
    unit/
scripts/                    Backend validation and explicit local utilities
package.json                Shared dependency and script manifest
package-lock.json           Validated dependency lockfile
```

The frontend and backend snapshots exclude the older, inactive server folders,
credentials, local caches, generated output, and documentation.

## Documentation directory

```text
docs/
  ai-workflow/               Execution process, batch plan, tracker
  api/                      API documentation
  architecture/             Domain designs and contracts
  development/              Build and CI documentation
  implementation-reports/   Prompt-specific reports and historical evidence
    evidence/               Checked JSON inventories and text logs
  integrations/             Provider integration designs and runtime guidance
  prompts/                  Approved/proposed prompt records
  restaurant-platform/      Core completion roadmap
  runbooks/                 Operational and verification procedures
  *.md                      Feature UX notes, API contracts, prompt log
.github/
  copilot-instructions.md
  prompts/                  Existing execution and report-audit prompts
README.md                   Existing project overview, preserved as supplied
```

Start with the [core roadmap](docs/restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md),
[workflow](docs/ai-workflow/README.md), [batch tracker](docs/ai-workflow/BATCH-TRACKER.md),
[prompt log](docs/prompt-log.md), [prompts](docs/prompts/), and
[implementation reports](docs/implementation-reports/).

## Archive boundaries and validation

- The archive retains all 269 existing Markdown documents under `docs/`,
  23 JSON evidence files, six text logs, three workflow Markdown files under
  `.github/`, and the existing root README.
- All six browser screenshots are excluded by explicit user choice. Reports
  mentioning those screenshots are retained as historical records; their image
  links are unavailable in this branch.
- Existing documentation was copied without rewriting historical outcomes.
  Statements in the README, prompts, reports, or tracker may describe earlier
  implementation states. They do not override current source or establish
  present acceptance.
- Relative links to application code cannot resolve in a documentation-only
  branch. Use the code snapshots above for source inspection. Historical
  missing links are not repaired by inventing files or approval records.
- Publication checks cover file coverage, source-copy integrity, JSON syntax,
  credential-pattern scanning, and this index's local links. Application tests,
  builds, PostgreSQL/Redis runtime verification, and authenticated-browser
  acceptance are not run for this documentation-only step.
- Private environment files, demo-login credentials, application source,
  executable CI workflows, dependency manifests, generated output, and caches
  are not included.

Publishing these records is not acceptance, human batch closure, or permission
to execute any archived prompt.

## Publication check results

- 305 selected files: 274 Markdown files, 23 JSON files, six text logs,
  the existing license, and the existing ignore file.
- All 304 copied files match their local source bytes. This index is the only
  newly authored document.
- All 23 JSON files parse, including files with a UTF-8 byte-order mark.
  Credential-pattern checks found no unreviewed matches.
- This index's local links resolve. A bounded Markdown link scan of the archive
  found 263 missing code/excluded-resource link occurrences, 26 missing
  documentation link occurrences, and 11 other missing local link occurrences.
  These are archive limitations, not repaired or passing links; the scan does
  not verify external URLs or fragment anchors.
- Existing Markdown whitespace is preserved, including two-space hard breaks.
  A whitespace-diff warning is not represented as a clean check.
