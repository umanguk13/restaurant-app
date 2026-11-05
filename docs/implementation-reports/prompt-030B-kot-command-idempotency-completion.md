# Prompt 030B — KOT Command Idempotency Completion

## Status

COMPLETE

## 1. Scope

Completed the retry contract for KOT command mutations without introducing a second idempotency architecture. The implementation reuses the existing outlet-scoped `Idempotency-Key` pattern and applies it to:

- `POST /api/v1/kots/{id}/transition`
- `POST /api/v1/kots/{id}/reprint`
- `POST /api/v1/kots/{id}/void`

## 2. What Changed

- Added `Idempotency-Key` support to the KOT command controllers.
- Added command idempotency handling in the KOT use-cases.
- Added request hashing for command payloads so same-key/different-payload retries are rejected.
- Added replay behavior so same-key/same-payload retries return the existing KOT without repeating the mutation work.
- Documented the command idempotency contract in the kitchen architecture note and OpenAPI surface.

## 3. Behavioral Contract

- Same outlet + same idempotency key + same command payload replays the stored result.
- Same outlet + same idempotency key + different command payload is rejected with a conflict.
- Successful command execution links the idempotency key back to the KOT.
- Retries do not create duplicate history or audit entries once a command has already been linked.

## 4. Validation

- `npm run server:test -- --runTestsByPath server/tests/unit/kitchen.use-cases.test.ts server/tests/unit/openapi.kitchen.test.ts`
- `npm run server:build`
- `npm run server:test`

## 5. Files Changed

- `server/src/modules/kitchen/application/use-cases.ts`
- `server/src/modules/kitchen/domain/entities.ts`
- `server/src/modules/kitchen/presentation/controllers.ts`
- `server/src/infrastructure/openapi/kitchen.openapi.ts`
- `server/tests/unit/kitchen.use-cases.test.ts`
- `server/tests/unit/openapi.kitchen.test.ts`
- `docs/architecture/kitchen-kot.md`
- `docs/prompt-log.md`

## 6. Notes

- Live PostgreSQL concurrency and rollback behavior were not exercised in this environment.
- The implementation stays within the existing KOT idempotency table and outlet scope rather than adding a separate command-idempotency store.