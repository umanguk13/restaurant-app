# API Contracts Index

The canonical frontend contract now lives under [docs/architecture](docs/architecture) and the shared Angular contract source is [client/src/app/core/api/api.contracts.ts](../client/src/app/core/api/api.contracts.ts).

This legacy note remains as an index so older references keep working.

## Canonical documents

- [Domain model](docs/architecture/domain-model.md)
- [Entity relationships](docs/architecture/entity-relationships.md)
- [API contract](docs/architecture/api-contract.md)
- [Authorization contract](docs/architecture/authorization-contract.md)
- [API error contract](docs/architecture/api-error-contract.md)

## Current status

The frontend remains mock-driven. These documents define the target backend and API contract shape without implementing server routes, persistence, or authentication.
