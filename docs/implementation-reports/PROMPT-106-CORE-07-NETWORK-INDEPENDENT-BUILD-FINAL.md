# Prompt 106 — CORE-07 Network-Independent Build & CI Reliability — Final Report

## 1. Final status

**CORE-07: PARTIALLY_IMPLEMENTED.** The network-dependent font fetch is removed and the local `ci:validate` sequence passed. Not achieved or not run: an OS-level offline build, execution of the GitHub Actions workflow, budget-warning remediation, and non-production deployment/readiness verification. This report is not acceptance or human approval.

## 2. Initial Git state and preservation

- Branch `main`, revision `c71413f`. The worktree was already dirty: 101 status entries (tracked modifications such as `package.json`, `client/src/index.html`, `client/ngsw-config.json`, plus many untracked paths including `.github/`, `package-lock.json`, and the four over-budget component `.scss` files).
- Nothing was reset, cleaned, stashed, discarded, staged, committed or pushed. Unrelated work was preserved.
- Note: `package-lock.json` and `.github/` are **untracked**. `npm ci` in CI needs the lockfile committed; committing is outside this prompt.

## 3. Initial build audit

- Angular 21 `@angular/build:application`; `ng build` defaults to the `production` configuration; `build:client:pwa` was identical to it (service worker is in base options). No `lint` target exists in `angular.json`, so `npm run lint` is not functional.
- Baseline production build (network available) passed (exit 0). Its `dist/client/browser/index.html` was 13.6 kB with 35 `@font-face` rules pointing to `fonts.gstatic.com`: Angular's font inlining fetched the Google Fonts CSS from `client/src/index.html` at build time. So the Google Fonts blocker was **still current**.
- No other remote URLs in `client/src` apart from that link (search for `http(s)://`, `@import`, `@font-face`, `url(`). Icons/manifest are local SVG/JSON.
- Existing CI: Node 20, `npm ci --legacy-peer-deps`, config validate, backend tests, backend build, client build; no frontend tests, no PWA build.
- `npm ci` without `--legacy-peer-deps` fails (`Missing: openapi-types@12.1.3 from lock file`); with the flag `npm ci --dry-run` succeeds. The flag was therefore retained.

## 4. External dependency matrix

| Build dependency | Local/external | Required at build time? | Behavior before | Action |
|---|---|---|---|---|
| Google Fonts CSS (`fonts.googleapis.com`) | External | Yes (Angular font inlining) | Fetched and inlined into index.html | Removed link; replaced with local Inter |
| Google font files (`fonts.gstatic.com`) | External | Referenced by inlined CSS | Loaded from CDN at runtime | Replaced by bundled files in `media/` |
| `@fontsource/inter` 5.3.0 (OFL-1.1) | Local (npm devDependency) | Yes | Not present | Added; fetched only by `npm install/ci` |
| Global/component CSS and SCSS | Local | Yes | No remote imports | None |
| Icons (`assets/icons/*.svg`), manifest | Local | Yes | Local | None |
| Service worker config | Local | Yes | `/media/**` not cached | Added `/media/**` |
| npm registry | External | Only for dependency install | Documented? No | Documented in BUILD-AND-CI.md |
| tsconfig files | Local | Yes | — | None |

## 5. Font and asset changes

- Added [fonts.css](../../client/src/fonts.css) (latin and latin-ext, weights 400/500/600/700/800 — the same weights as the old link; latin-ext keeps `₹` etc.) and listed it before `styles.css` in the `build` and `test` `styles` of [angular.json](../../angular.json).
- Removed the three Google Fonts `<link>` lines from [index.html](../../client/src/index.html). `--font-*` stacks (`'Inter', 'Segoe UI', sans-serif`) are unchanged.
- Added `@fontsource/inter@5.3.0` to `devDependencies` (lockfile updated). Licence OFL-1.1 (recorded in lockfile).
- Added `/media/**` to [ngsw-config.json](../../client/ngsw-config.json); `ngsw.json` now lists the font files (40 matches).
- Fontsource CSS declares both `woff2` and `woff` sources, so 20 files are emitted under `media/`. Not trimmed (would need hand-written `@font-face`).
- No visual/browser comparison was performed; typography equivalence is by identical family/weights only.

## 6. Build script changes ([package.json](../../package.json))

- Added `build:client:dev`, `test:client` (`ng test --watch=false --browsers=ChromeHeadless`), `ci:validate` (config:validate → server:test → server:build → test:client → build:client → build:client:pwa, joined by `&&`).
- Existing scripts unchanged. `engines.node` changed from `>=18` to `^20.19.0 || ^22.12.0 || >=24.0.0` to match the Angular CLI's actual requirement.
- Exit-code propagation relies on `&&`; a deliberate failing-step test was not run.

## 7. CI workflow changes ([ci.yml](../../.github/workflows/ci.yml))

Added "Frontend unit tests" (`npm run test:client`) and "Client PWA production build"; the client build step was renamed. Node 20, `npm ci --legacy-peer-deps`, random per-run JWT secrets, no repository secrets for build, no database service were already in place and retained. Deployment automation not added. **The workflow was not executed**; `ubuntu-latest` Chrome availability for Karma is assumed, not verified.

## 8. Bundle/style budget findings

Current production build:
- Initial total 926.66 kB (was 924.41 kB; +2.25 kB from the self-hosted font CSS now in the styles bundle rather than inlined in HTML) vs 500 kB warning / 1 MB error.
- Component styles over the 5 kB warning: inventory 5.62 kB, orders 5.07 kB, online-ordering 5.22 kB, POS 5.27 kB (values from the baseline run; the guarded run reported the same four warnings).
- Budgets were not raised. No style changes were made: the four `.scss` files are untracked in-progress work with duplicated button/eyebrow/state rules; a shared-style extraction is a separate follow-up, as is bundle splitting.

## 9. Files changed

[angular.json](../../angular.json), [package.json](../../package.json), `package-lock.json` (untracked), [fonts.css](../../client/src/fonts.css) (new), [index.html](../../client/src/index.html), [ngsw-config.json](../../client/ngsw-config.json), [ci.yml](../../.github/workflows/ci.yml), [BUILD-AND-CI.md](../development/BUILD-AND-CI.md) (new), [README.md](../../README.md), [CORE roadmap](../restaurant-platform/CORE-APPLICATION-COMPLETION-ROADMAP.md) (CORE-07 row), [BATCH-TRACKER.md](../ai-workflow/BATCH-TRACKER.md) (Prompt 106 row), this report. `dist/` is regenerated output. A diagnostic script was kept outside the repository.

## 10. Commands and results

| Command | Result |
|---|---|
| `npm run build:client` (baseline, before changes, network available) | exit 0; 924.41 kB; 4 style warnings + initial budget warning |
| `npx ng test --watch=false --browsers=ChromeHeadless` | exit 0; 221 of 221 SUCCESS |
| `npm install --save @fontsource/inter --legacy-peer-deps`, then moved to devDependencies (`npm uninstall`/`npm install --save-dev @fontsource/inter@5.3.0 --legacy-peer-deps`) | exit 0 |
| `npm ci --dry-run` | exit 1 (lock out of sync without flag); `--legacy-peer-deps` variant exit 0 |
| `npm run ci:validate` (NODE_ENV=test, `REDIS_ENABLED=false`, `OPENAPI_ENABLED=false`, random JWT secrets) | **exit 0**, 4m49s: config valid; backend Jest 92 suites passed, 25 skipped (of 117); 334 tests passed, 193 skipped (527); server build ok; Karma 221 SUCCESS; client production and PWA builds ok |
| `git diff --check` | No whitespace errors (only CRLF conversion notices) |

Only the combined run is a full backend result; skipped tests are not runtime passes. No PostgreSQL runtime, migration, authenticated-browser, or manual test was run. Frontend tests ran once before the `ngsw-config.json` edit and again inside `ci:validate`.

## 11. Offline / network-independent evidence

Categories:
1. **Normal production build** (network available, baseline): passed; it **did** fetch Google Fonts.
2. **Build with installed dependencies, no external asset retrieval — passed with a guard.** Run with `NG_BUILD_CACHE=0` and `NODE_OPTIONS=--require net-guard.cjs`, a diagnostic hook that records and blocks any non-loopback `net.Socket.connect`/`dns.lookup` in the CLI process and its workers. Guard proof: a fetch to `fonts.googleapis.com` under the hook failed with `ENETUNREACH` and logged `BLOCKED_CONNECT`. `npm run build:client` and `npm run build:client:pwa` each exited 0 with **0 blocked attempts**, 10 guarded processes each; output `index.html` had 10 `@font-face` rules (from local files) and 0 `https://fonts` references; 20 files in `media/`.
3. **Fully offline build: NOT established.** The network adapter was not disabled, no firewall/OS isolation was used (would need system changes), and the guard only covers Node-level connections in these processes. The npm registry was reachable (HTTP 200) during the session. Status: NOT_RUN for true offline. No npm cache or user-level install was removed.

## 12. Known warnings and blockers

- Budget warnings (section 8) remain.
- `npm run lint` has no configured target.
- `--legacy-peer-deps` is a required install flag (peer-dependency conflict not resolved here).
- `package-lock.json` and `.github/` are untracked; CI requires them committed.
- CI workflow unexecuted; Chrome in CI unverified.
- CORE-02 through CORE-06 outstanding acceptance limitations are unchanged (PostgreSQL/authenticated-browser acceptance deferred; multi-organization switching, Online Ordering context, and procurement-selector limits as recorded in their reports).
- Aggregator integrations were untouched. No database schema, migration or business behavior changed.

## 13. CORE-07 status

**PARTIALLY_IMPLEMENTED.** Verified: remote font dependency removed; local `ci:validate` passes; production/PWA builds pass under a network guard. Not verified: true offline build, CI execution, deployment/readiness smoke, release-grade dependency/security review.

## 14. Recommended next P0 task

Commit/track `package-lock.json` and the workflow with explicit authorization and run CI once; then the consolidated P0 hardening pass (disposable-PostgreSQL and authenticated-browser acceptance for CORE-02–CORE-06), which also covers CORE-07 deployment-readiness evidence. Do not start it automatically.
