# Build, test and CI guide

Last updated by Prompt 106 (CORE-07). Statements here describe configuration; see the [Prompt 106 report](../implementation-reports/PROMPT-106-CORE-07-NETWORK-INDEPENDENT-BUILD-FINAL.md) for the evidence actually collected.

## Requirements

- Node.js `^20.19.0 || ^22.12.0 || >=24.0.0` (Angular 21 CLI requirement; CI and the Dockerfile use Node 20) and npm 9+.
- Install with `npm ci --legacy-peer-deps`. The flag is required: without it `npm ci` reports the lockfile out of sync (`openapi-types` optional peer) in the current dependency set.
- `package-lock.json` must be present in the checkout for `npm ci`.
- Frontend tests need a Chrome/Chromium binary (`ChromeHeadless`).

## Commands

| Purpose | Command |
|---|---|
| Client development build | `npm run build:client:dev` |
| Client production build (default Angular configuration) | `npm run build:client` |
| Client PWA production build (service worker enabled via `client/ngsw-config.json`) | `npm run build:client:pwa` |
| Backend TypeScript build | `npm run server:build` |
| Backend tests (Jest) | `npm run server:test` |
| Frontend tests (Karma, single run) | `npm run test:client` |
| Configuration validation | `npm run config:validate` (needs `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`) |
| Complete CI validation | `npm run ci:validate` |

`ci:validate` chains the steps with `&&`, so the first failing step stops the run with a non-zero exit code. `npm run lint` maps to `ng lint`, but no lint target is configured in `angular.json`; it is not part of CI.

## Local asset strategy

- Inter (OFL-1.1) is self-hosted through the `@fontsource/inter` devDependency. `client/src/fonts.css` imports the latin and latin-ext subsets for weights 400–800 and is listed in the `styles` of the `build` and `test` targets in `angular.json`. Angular bundles the font files into `dist/client/browser/media/`.
- `client/src/index.html` has no remote font or stylesheet links, so the production build no longer fetches Google Fonts to inline them.
- `client/ngsw-config.json` caches `/media/**` so fonts are available to the PWA offline.
- Icons and the manifest are local files under `client/src/assets` and `client/src/manifest.webmanifest`.

## CI sequence (`.github/workflows/ci.yml`, `validate` job)

`npm ci --legacy-peer-deps` → config validation (random per-run JWT secrets, no repository secrets) → backend tests → backend build → frontend tests → client production build → client PWA production build. Some backend suites are skipped in the CI configuration (25 of 117 suites in the Prompt 106 local run); skipped tests are not runtime passes. CI provides no database and uses no shared or production database. A separate `secret-scan` job runs gitleaks.

## Remaining external dependencies

- npm registry access for `npm ci` (not needed afterwards).
- Runtime: the API (`/api` proxy), PostgreSQL, and optional Redis. None is needed to compile the client.

## Known warnings

The production build emits budget warnings: initial bundle above 500 kB, and component styles above 5 kB for inventory, orders, online-ordering and POS. Budgets were deliberately not raised. See the Prompt 106 report for current figures and follow-up.
