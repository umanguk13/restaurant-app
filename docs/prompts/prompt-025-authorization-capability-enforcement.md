# Prompt 025 - Authorization, Capability Resolution & Scope Enforcement

**Status:** Complete

## Scope

Implement the backend authorization foundation on top of the existing access-control and authentication modules. Enforce scoped capabilities, resolve role permissions, validate resource ownership chains, and fail closed on authorization uncertainty.

## Completed

- Added a dedicated authorization module under `server/src/modules/authorization/`.
- Reused the Prompt 023 permission catalog and expanded it to cover scoped tenancy and access-control operations.
- Added centralized capability resolution for `can(domain, action, scope?)`.
- Added explicit scope resolution for organization, workspace, restaurant, and outlet resources.
- Added fail-closed middleware that returns `401`, `403`, or `400` for invalid scope resolution.
- Protected the access-control routes with authenticated capability guards.
- Protected the tenancy routes with authenticated capability guards.
- Preserved Prompt 024 authentication/session behavior.
- Added OpenAPI bearer-auth documentation and protected-route security metadata.
- Added unit tests for scope inheritance, cross-tenant denial, missing assignment, missing permission, inactive user handling, and fail-closed behavior.
- Added middleware integration tests for `401`, `403`, and successful scoped access.

## Validation

- `npm run server:build`
- `npm run server:test`
- `npm run build:client`

## Results

- Backend build passed.
- Backend tests passed.
- Client build passed.

## Notes

- Authorization and authentication remain separate.
- No Redis, RabbitMQ, WebSockets, or Module Federation work was introduced.