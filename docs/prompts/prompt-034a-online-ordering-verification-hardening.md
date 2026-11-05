# Prompt 034A - Online Ordering Verification & Hardening

## Status

PARTIAL

## Scope

Harden and verify the Prompt 034 online-ordering foundation without redesigning the architecture or introducing a parallel order system. The existing flow remains:

`QR / Online Ordering -> OrderingSession -> Catalog -> Orders -> downstream domains`

## Existing Implementation Reviewed

Reviewed the online-ordering application use cases, controllers, routes, validators, Sequelize repositories/models, migration, audit sanitization, and the canonical Orders and Catalog integrations.

## Hardening Completed

- Enforced ordering-session expiry at application level. An active session whose `expiresAt` is in the past is transitioned to `EXPIRED` and rejected before public session context or public order creation can proceed.
- Added a focused regression test for expired-session rejection and state transition.
- Replaced predictable QR and session token fallbacks based on table/channel identifiers and timestamps with cryptographically random tokens generated using `node:crypto`.
- Extended audit sanitization to remove explicit `sessionToken` and `qrToken` fields from persisted metadata and snapshots.
- Extended audit unit coverage for the explicit public-ordering token property names.

## Validation Results

- Focused online-ordering and audit tests: passed
- Full server test suite: 43 suites passed, 2 suites skipped; 136 tests passed, 5 skipped
- `npm run server:build`: passed
- Touched-file diagnostics: no errors

## PostgreSQL Runtime Verification

POSTGRESQL NOT VERIFIED.

Migration status could not be executed because the environment has no configured database. After supplying temporary validation JWT secrets, the migration command reported `Database is not configured`.

Static migration review remains required for the online-ordering migration and should be followed by live `up`, status, and `down` verification when PostgreSQL is configured.

## Remaining Work

- The current route set has no public menu endpoint. A public menu boundary still needs an explicit product/API decision and implementation or documented deferral. It must filter by the active session's restaurant/outlet and rely on Catalog validation for menu, availability, pricing, and modifier data.
- Real PostgreSQL verification of migrations, public session creation, public order creation, rollback, and idempotent replay remains pending.
- Public HTTP authorization and cross-tenant integration tests remain pending because the current focused coverage is use-case level.

## Architecture Note

No new order model or ordering flow was introduced. Public order creation continues to resolve tenant scope from the active ordering session and delegate financial calculation and item validation to the existing Orders use case.
