# Prompt 036B — Loyalty Final Runtime Verification

## Status

PARTIAL

## Scope

This prompt closes the remaining Loyalty runtime acceptance gaps in the existing backend without redesigning the module or expanding scope beyond the established Loyalty architecture.

It is intentionally limited to:

- Order-to-Loyalty earning integration
- same-order duplicate protection
- same-order concurrency safety
- independent-order concurrency safety
- concurrent redemption safety
- reversal semantics
- rollback failure injection
- account and reward lifecycle HTTP surfaces
- authorization/security matrix
- audit verification
- migration/runtime integrity
- OpenAPI parity
- final regression safety

## Current State

The current Loyalty foundation already includes:

- restaurant-scoped loyalty programs
- loyalty accounts with server-generated numbering
- immutable loyalty transaction ledger
- reward catalog foundation
- customer ownership validation
- tenant-scoped auth capability registration
- database uniqueness for duplicate order earnings
- Postgres-backed runtime verification for migration, creation, account creation, earn/redeem, and cross-tenant isolation

## Remaining Acceptance Gaps

The following items remain explicitly unverified or incomplete under the strict runtime acceptance rule in the prompt:

- real persisted Order earning against the existing Orders domain
- same-order duplicate sequential test with persisted PostgreSQL evidence
- 10-way concurrent same-order earning proof
- 10-way concurrent independent-order earning proof
- 10-way concurrent redemption proof
- reversal API and reversal ledger behavior
- rollback injection for account, earn, redeem, and adjustment
- complete account lifecycle HTTP surfaces
- complete reward update/deactivate HTTP surfaces
- authorization/security matrix across all sensitive endpoints
- audit verification for reverse/failed mutations
- full OpenAPI parity for newly exposed routes

## Runtime Environment

- PostgreSQL: 18.x scratch verification was used during earlier Loyalty runtime exercises
- Host: localhost
- Port: 55432
- Scratch database: restaurant_loyalty_036
- Node.js: current project engine requires >=18
- npm: current workspace npm version used for project commands
- runtime flag: LOYALTY_RUNTIME=1 for the real Postgres runtime suite

## Migration Evidence

Verified earlier during the Loyalty foundation phase:

- migration up passed
- migration down passed
- migration re-up passed
- loyalty schema existed under postgres
- tables and indexes were created as expected
- unique constraints and partial indexes were present

## Order Integration Evidence

Not yet completed under this prompt. The implementation still lacks the final real persisted Order -> Loyalty earning runtime proof required by the acceptance criteria.

Required proof still pending:

- persisted Order fixture created through the existing Orders domain
- customer ownership validation against the Order
- restaurant ownership validation against the Order
- active LoyaltyProgram + active LoyaltyAccount check
- eligible subtotal after order discount before tax
- integer points conversion
- single EARN row creation
- correct beforeBalance and afterBalance
- no duplicate order earning

## Same-Order Duplicate Protection

The database uniqueness strategy exists, but the required full real PostgreSQL verification of sequential and concurrent same-order attempts remains incomplete.

## Independent Order Concurrency

The project has account concurrency evidence for account creation, but the required 10 independent real Order earning scenario is not yet proven.

## Concurrent Redemption

The project has single-account balance mutation evidence, but 10 concurrent redemption requests with actual PostgreSQL stress validation are not yet complete.

## Reversal Evidence

The project has a reversal type in the domain model, but the final runtime API, immutable ledger semantics, duplicate rejection behavior, and balance verification are not yet complete.

## Rollback Evidence

A test-only failure seam exists in concept, but the required rollback proof for:

- account creation
- earn
- redeem
- adjustment

has not been fully executed under PostgreSQL runtime conditions.

## Authorization Matrix

The existing auth middleware and capability model are present, but the final real HTTP matrix covering missing headers, malformed JWTs, inactive users, wrong tenant scope, closed accounts, inactive programs, and client override rejection is not fully completed.

## Audit Evidence

Audit integration exists and is used in the Loyalty flow, but the final runtime proof for all sensitive mutation types and rejected security events remains incomplete.

## OpenAPI Evidence

OpenAPI coverage exists for many routes, but the final route parity for account lifecycle, reward lifecycle, reversal, and transaction filters remains incomplete relative to the required closure prompt.

## Test Results

Earlier verified evidence:

- Loyalty unit tests: passed
- Loyalty runtime test suite: passed
- backend regression: passed for the existing verified run set
- typecheck: passed
- backend build: passed
- client build: passed with existing bundle-size warnings

Still pending under this prompt's strict acceptance gate:

- same-order concurrency runtime test
- independent-order concurrency runtime test
- concurrent redemption runtime test
- reversal runtime test
- rollback runtime tests
- authorization matrix runtime test
- full PostgreSQL validation of all listed acceptance criteria

## Defects Found

No final production defect was identified in the existing Loyalty foundation. The current state is limited by missing runtime verification for the remaining acceptance criteria, not by an observed code regression.

## Remaining Limitations

This prompt is intentionally not complete because the following critical runtime proofs are still missing:

- real persisted Order earning
- concurrency of same-order earnings
- independent order concurrency
- concurrent redemption under contention
- reversal transaction behavior
- rollback failure injection and proof
- complete HTTP authorization matrix
- full OpenAPI parity for final route set

## Final Assessment

PARTIAL

This prompt requires real PostgreSQL runtime evidence for every critical financial and security requirement. Until those final runtime proofs are executed, the Loyalty module cannot be marked COMPLETE.
