# Authentication Domain

The authentication domain provides the backend foundation for identity verification and session lifecycle management. It is intentionally separate from authorization so the access-control module can remain focused on permissions and scope assignment.

## Responsibilities

- Verify user credentials during login.
- Issue signed JWT access tokens.
- Persist refresh-token sessions and rotate them on refresh.
- Expose the authenticated identity to request handling.
- Support password changes and session revocation.
- Revoke all active refresh-token sessions when an administrator deactivates an account.

## Canonical model

- `AuthenticatedUser` represents the user data returned by auth flows without credential secrets.
- `AuthenticatedIdentity` represents the request-scoped identity extracted from a valid access token.
- `Session` represents a refresh-token session row stored in the database.
- `LoginInput`, `RefreshInput`, and `PasswordChangeInput` describe the auth request payloads.
- `LoginResult` contains the access token, refresh token, expires-at values, and the sanitized user payload.

## Storage rules

- Passwords are stored as bcrypt hashes.
- Refresh tokens are never stored in plaintext.
- Refresh-token lookup uses deterministic SHA-256 hashes.
- Session rows track creation, expiry, last use, and revocation state.
- User administration exposes only sanitized access-domain users; credential hashes and tokens are excluded from API responses and access audit metadata.
- A local user may be created without a password in `INVITED` state. The API does not claim that an invitation was delivered. Activating an account requires an existing password hash.

## Public routes

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`
- `PATCH /api/v1/auth/password`

## Boundary notes

- Authentication verifies identity.
- Authorization decides capabilities.
- The auth module does not evaluate permission matrices.
- The access-control module does not manage credentials or tokens.
- The access administration API uses the existing password hasher and session repository rather than creating a parallel identity or invitation subsystem.
- Account status is checked during authentication; deactivation revokes refresh sessions, while authorization resolves current grants from persistence instead of embedding role permissions in a JWT. Runtime/session invalidation behavior still requires isolated database and browser verification for CORE-03 acceptance.