# Prompt 086 - Cross-Platform npm Lockfile Repair and Linux Validation

**Final status:** `LOCKFILE_REPAIR_PASS`

**Organizational Phase A gate:** `PHASE_A_BLOCKED`

## Result

The reviewed addition-only lockfile repair passes clean Linux installation with both tested npm versions. The Prompt 085 runner image builds successfully using the application's Node 20 Alpine baseline, and all required dependency/backend regressions passed. No PostgreSQL provisioning, migrations or runtime scenarios were performed.

## Scope and dependency diagnosis

Git status and the staging state were inspected first. The repository already had extensive modified and untracked work, including its package manifest and lockfile. Original manifest/lockfile snapshots were kept outside the worktree so this prompt's changes could be compared against the actual starting files, not an unrelated Git baseline. Nothing was staged, reverted or committed.

The package manager is npm, with `package-lock.json` format 3. The manifest requires Node >=18 and npm >=9. Root dependency declarations, development declarations and engine metadata matched the original lockfile exactly. The existing `piscina: 5.3.2` override was preserved.

There was no repository, user or global npmrc file, and no `NPM_CONFIG_*` environment override was present in the inspected host process. Relevant host defaults were `legacy-peer-deps=false`, optional dependencies not disabled, empty omit/include, package-lock enabled and install scripts enabled. Both Dockerfiles explicitly use `--legacy-peer-deps`; that behavior remains. The lockfile does not record which flags or npm version originally generated it, so its generation history is not claimed.

### Confirmed cause

The original lockfile contained 955 package records but lacked 99 optional-package records referenced by seven already-locked parent packages. The missing entries were predominantly non-Windows platform variants. This is consistent with an incomplete cross-platform lockfile, but the exact historical operation that produced it is not established.

| Locked parent | Locked version | Missing records restored |
|---|---|---:|
| `@napi-rs/nice` | 1.1.1 | 16 |
| `@parcel/watcher` | 2.6.0 | 11 |
| `esbuild` | 0.28.1 | 25 |
| `lmdb` | 3.5.1 | 6 |
| `msgpackr-extract` | 3.0.4 | 5 |
| `rolldown` | 1.0.0-rc.4 | 12 |
| `rollup` | 4.63.4 | 24 |
| **Total** | | **99** |

The rollup family includes its already-declared optional `@napi-rs/lzma-linux-x64-gnu@1.5.1`, not only packages named `@rollup/rollup-*`.

The original three reported records were therefore not the complete problem.

## Node/npm comparison and repair selection

Actual versions were measured inside the Linux images, not inferred from the Dockerfile tags:

| Environment | Node | npm | Original lockfile validation |
|---|---|---|---|
| Existing application image base, `node:20-alpine` | 20.20.2 | 10.8.2 | Dry-run `npm ci` accepted it; exit 0 |
| Original Prompt 085 image base, `node:24-alpine` | 24.22.0 | 11.19.1 | Dry-run `npm ci` rejected 99 missing records; exit 1, `EUSAGE` |
| Host (not used to generate dependency metadata) | 24.20.0 | 11.5.2 | Not substituted for the clean Linux installs |

Both original-lock probes ran `npm ci --dry-run --ignore-scripts --legacy-peer-deps --no-audit --no-fund` in fresh containers with copies of only the manifests. No packages were actually installed by these read-only lock-consistency probes. The stricter npm 11 validation exposed the incomplete lock graph; the evidence does not show that Node 24 itself caused it. Node 20's dry-run success alone would not constitute a repaired cross-platform lockfile.

A lockfile-only candidate generated in an isolated copy using npm 10.8.2 did not restore the missing records and proposed removing `openapi-types`. That candidate was rejected.

The accepted metadata was generated in a separate, clean copy using npm 11.19.1:

```text
npm install --package-lock-only --legacy-peer-deps --ignore-scripts --no-audit --no-fund
```

This command was a metadata-generation step, **not** a replacement for `npm ci` in either Dockerfile. It proposed 99 additions, zero changes to retained records and removal of the existing `openapi-types` record. That removal was not accepted. The original peer record was retained, and only the 99 justified additions were merged into the original lockfile while preserving its existing order and CRLF line endings.

Every added record was checked against an exact optional dependency version declared by an original parent. All additions retain npm-generated registry URLs, SHA-512 integrity, optional flags and platform/dependency metadata. No existing resolution was discarded.

The runner now follows the application's established Node 20 Alpine baseline. The production application Dockerfile was not changed. The separate clean npm 11 installation described below demonstrates that switching the runner to npm 10 is not merely hiding the lockfile defect.

## Complete manifest/lockfile diff review

- Root `package.json`: byte-for-byte unchanged from the initial snapshot, including all pre-existing edits.
- All 955 original lockfile records: unchanged in every field, including every existing direct/transitive version, integrity value and dependency declaration.
- Added 99 records; removed zero records; changed zero existing records.
- Lockfile text diff against the starting snapshot: **1,718 lines added, zero removed** using a patience diff; original record order and CRLF formatting preserved.
- Repaired record count: 1,054; unresolved optional-dependency edges: zero.
- Each new record is optional, uses HTTPS on `registry.npmjs.org`, has no embedded URL credentials, and includes SHA-512 integrity. No environment files, credentials, local paths or diagnostic archives were added.
- No manifest ranges, overrides, peer-resolution flags or optional-dependency enablement were changed.

SHA-256 evidence:

| File/state | SHA-256 |
|---|---|
| Manifest, unchanged | `8198cb9c6cd38058a9a256a9766df89f8ab3c733cadc79d352ea39ca31a1785d` |
| Original lockfile | `d95b6763d434e93dcb63ec07cde3e52e69d5115ed530f0f65b538294ca9c0af5` |
| Repaired lockfile | `f7e6f481d0ae54de27d8e8828e9b18e24d44b14e075f62f5b5385797d9001cca` |

## Clean Linux installation and runner build

The Prompt 085 Dockerfile was built directly, without Compose provisioning:

```powershell
docker build --no-cache --progress plain -f infrastructure\docker\Dockerfile.prompt085-runtime -t restaurant-prompt085-runtime:local .
```

**Exit 0.** The dependency layer ran freshly, not from an earlier successful install layer. It copied only the manifest and lockfile before running:

```text
npm ci --legacy-peer-deps --no-audit --no-fund
```

On Node 20.20.2 / npm 10.8.2, this installed **929 packages**. Install scripts were not disabled. Before/after SHA-256 checks of both manifests passed. The build verified the actual installed versions of:

- `@napi-rs/nice-linux-x64-musl@1.1.1`
- `@parcel/watcher-linux-x64-musl@2.6.0`
- `@esbuild/linux-x64@0.28.1`

The Dockerfile's checks use `process.arch` rather than assuming every future build is x64. The Dockerfile-specific ignore file excludes host `node_modules`, environment files and keys and allowlists backend source/tests/configuration. No Windows dependency tree was reused.

The image build reached its final export/unpack step and completed. Retained image:

```text
restaurant-prompt085-runtime:local
sha256:721df91b0749d11d05af605bbeabe0daa7065f911d449a8793d33de96f2e59c4
purpose=prompt085-aggregator-runtime
user=node
```

The measured Node 20 base digest was `sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293`. The existing tag-based convention was retained; future tag resolutions may differ and the Dockerfile logs actual versions.

A second clean Linux container, Node 24.22.0 / npm 11.19.1, copied only the repaired manifests into a new empty directory and ran the **same exact `npm ci` command**, exit 0, installing **926 packages**. Both manifest hashes remained unchanged and `npm ls` confirmed the same three Linux optional dependencies under the existing Angular/esbuild/piscina/sass dependency paths. No `--omit=optional`, unlocked install, or lock-validation bypass was used. The different package counts belong to different npm versions and are not represented as identical installations.

## Warnings and limits

- Existing deprecation warnings remain for `rimraf@3.0.2`, `inflight@1.0.6`, `glob@7.2.3`, `glob@10.5.0`, `@angular/platform-browser-dynamic@21.2.25` and `@angular/animations@21.2.25`. No unrelated upgrades were made.
- npm 11.19.1 additionally warned about six install scripts not covered by its `allowScripts` policy: `@parcel/watcher`, `@scarf/scarf`, `esbuild`, `lmdb`, `msgpackr-extract` and `unrs-resolver`. No broad script approval or policy bypass was added. The Node 20/npm 10 build is the primary runner acceptance environment and uses normal install-script behavior.
- npm emitted newer-version notices; npm was not upgraded.
- `--no-audit` was retained as requested. This task does not claim a dependency vulnerability audit.
- No live PostgreSQL acceptance or partner certification is established by a successful dependency install.

## Regression procedure

Regressions use the completed Linux image and its cleanly installed dependencies, not the existing Windows dependency directory. Test containers use `--network none --read-only --tmpfs /tmp`, with `AGGREGATOR_RUNTIME=0`; container-runtime opt-in is absent. Build output uses a temporary filesystem at `/app/dist`, owned by the non-root Node user. No database or host-source mounts are present.

Exact commands (the `sh` command is executed inside Linux):

```powershell
docker run --rm --network none --read-only --tmpfs /tmp -e AGGREGATOR_RUNTIME=0 --entrypoint npm restaurant-prompt085-runtime:local run server:test -- --runTestsByPath server/tests/unit/aggregator-runtime-target.test.ts server/tests/unit/aggregator-webhooks.test.ts server/tests/unit/aggregator-repository.test.ts server/tests/unit/aggregator-retry-worker.test.ts server/tests/integration/aggregator.postgres.runtime.test.ts

docker run --rm --network none --read-only --tmpfs /tmp -e AGGREGATOR_RUNTIME=0 --entrypoint npm restaurant-prompt085-runtime:local run server:test -- --runInBand

docker run --rm --network none --read-only --tmpfs /tmp --tmpfs /app/dist:uid=1000,gid=1000 --entrypoint sh restaurant-prompt085-runtime:local -c 'set -e; npm run server:build; node node_modules/typescript/bin/tsc -p server/tsconfig.spec.json --noEmit; echo Server-build-and-test-typecheck-PASS'

git diff --check
```

### Actual regression results

| Validation | Exit | Passed | Failed | Skipped |
|---|---:|---|---|---|
| Clean no-cache Node 20/npm 10 runner build, including `npm ci` | 0 | 929 packages installed; native-package and manifest-hash checks passed; image export/unpack completed | 0 | N/A |
| Separate clean Node 24/npm 11 `npm ci` | 0 | 926 packages installed; native-package and manifest-hash checks passed | 0 | N/A |
| Focused Linux aggregator tests plus gated PostgreSQL file | 0 | 4 suites / 21 tests | 0 | 1 PostgreSQL suite / 12 tests |
| Full Linux backend suite | 0 | 82 suites / 266 tests | 0 | 25 suites / 192 tests |
| `npm run server:build` inside Linux runner | 0 | Build passed | 0 build errors | N/A |
| Test TypeScript `tsc -p server/tsconfig.spec.json --noEmit` inside Linux runner | 0 | Check passed | 0 reported errors | N/A |
| `git diff --check` and scoped-file whitespace review | 0 | Passed | 0 whitespace errors | N/A |

The 12 aggregator PostgreSQL runtime tests are included in the skipped totals, not counted as passed. No regression failed after the repair. The expected original-lock npm 11 `EUSAGE` failure was the diagnostic baseline, not an ignored final failure. Git emitted only pre-existing LF/CRLF notices for unrelated client files.

## Database boundary, resources and preservation

No PostgreSQL container was started, no database connection was opened, and no migration or runtime fixture was executed. Migration 036 and scenarios A-G remain pending the separately authorized runtime task. Host/database guards, both runtime opt-in requirements and the internal-only Compose network design were not modified.

Read-only Docker inspection confirmed these task resources remained absent:

- Container `restaurant_prompt085_postgres`
- Container `restaurant_prompt085_runner`
- Network `restaurant_prompt085_internal`
- Volume `restaurant_prompt085_claim_fencing_data`

Diagnostic and regression containers were started with `--rm` and no published ports. The verified runner image is intentionally retained for the next task. Pulled official Node images and Docker build cache are retained. No unrelated Docker resource, shared BuildKit container/state, Windows PostgreSQL service, firewall setting or global Docker configuration was removed or changed. No prune was run.

Changed files for this prompt:

- `package-lock.json`: reviewed additions only.
- `infrastructure/docker/Dockerfile.prompt085-runtime`: align to Node 20, log versions, verify unchanged manifest hashes and installed native optional packages.
- `docs/integrations/zomato/POSTGRESQL-CLAIM-FENCING-RUNTIME-SETUP.md`: record cleared Linux-build prerequisite and retained-image preflight.
- This report.

The original root manifest, application Dockerfile, runtime orchestration/guards, Compose configurations, business logic and migrations were not edited. All unrelated starting worktree changes and untracked files were preserved.

## Preparing the separately authorized runtime attempt

The image build prerequisite is complete, but the Prompt 085 orchestrator intentionally refuses any existing task resource name, including its image tag. It must not be bypassed or weakened. Before a separately authorized fresh execution, verify and remove only the retained image tag:

```powershell
$image = (docker image inspect restaurant-prompt085-runtime:local | ConvertFrom-Json)[0]
if ($LASTEXITCODE -ne 0 -or $image.Id -ne 'sha256:721df91b0749d11d05af605bbeabe0daa7065f911d449a8793d33de96f2e59c4' -or $image.Config.Labels.'com.restaurant.test-purpose' -ne 'prompt085-aggregator-runtime') { throw 'Image identity differs; stop before cleanup.' }
docker image rm restaurant-prompt085-runtime:local
if ($LASTEXITCODE -ne 0) { throw 'Retained runner image tag was not removed; stop.' }
.\scripts\run-prompt085-runtime.ps1 -Execute
```

**The commands above were not executed in Prompt 086.** They deliberately let the existing orchestrator rebuild from the corrected files, verify disposable server/resource identity and fail closed before migrations or fixtures if anything differs.

The next recommended action is to authorize that fresh Prompt 085 isolated runtime attempt. Keep `PHASE_A_BLOCKED`; do not claim PostgreSQL runtime acceptance until its live migration and scenario assertions actually pass.
