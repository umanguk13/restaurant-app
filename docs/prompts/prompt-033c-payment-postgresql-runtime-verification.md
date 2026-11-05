# Prompt 033C - Payment PostgreSQL Runtime Verification & Persistence Completion

Status: PARTIAL

## Completed

- Extended the migration registry so the project-wide PostgreSQL migration runner includes the payment migration and the later module migrations already present in the repo.
- Fixed live migration SQL defects uncovered during PostgreSQL execution:
  - catalog partial indexes using the wrong timestamp column predicate
  - order partial indexes using a nonexistent deletion predicate
- Fixed JWT access-token signing so the token service no longer duplicates `sub`/`jti` between the payload and `jsonwebtoken` options.
- Added a guarded PostgreSQL integration test file for payment runtime verification.

## Live PostgreSQL Environment

- Local PostgreSQL 18 service on `localhost:5432` was available.
- The test harness created a scratch database for verification.
- PostgreSQL migration up/down/re-up was exercised through the existing migration runner.

## Current Blockers

- The live PostgreSQL integration harness still needs another pass to stabilize route-level payment authorization assertions.
- The concurrent payment-numbering assertion is currently failing in the live harness and should be treated as unresolved until the runtime path is rechecked.

## Notes

- This checkpoint should not be marked complete yet.
- The repository now has the PostgreSQL runtime scaffolding needed to continue the verification work without introducing a second persistence system.