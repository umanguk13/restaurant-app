# Settings and Configuration

## Ownership and persistence

The canonical hierarchy remains Organization → Workspace → Restaurant → Outlet. The `scoped_settings` table stores only curated, boolean feature-availability overrides, keyed by scope type, scope ID, and catalog key. Foreign keys, a scope-owner check, and a unique constraint prevent orphaned or duplicate overrides.

The first supported keys are:

- `features.onlineOrderingEnabled`
- `features.qrOrderingEnabled`

Both are inheritable and may be configured at any of the four scopes. A missing value is neutral. Any explicit `false` in the applicable ancestor chain restricts the feature; a lower scope cannot re-enable a feature restricted by a parent. Reset removes the local override and resolves the remaining chain.

These settings are an additional restriction, not a replacement for existing operational configuration. Online-ordering channels must still pass the existing restaurant-level online-ordering configuration checks; QR channels must still pass the existing restaurant/outlet QR configuration checks. The online-ordering use cases re-read the full organization/workspace/restaurant/outlet chain before session creation and when resolving an existing session, so persisted restrictions are enforced by the API rather than only by the UI.

## Existing configuration sources

Restaurant, outlet, and notification configuration remains owned by the existing restaurant-admin models and APIs. Currency, timezone, locale, tax, receipts, and business hours are not duplicated in `scoped_settings`. This avoids conflicting values with tenant master data and existing `restaurant_settings`, `outlet_settings`, and `notification_settings` consumers.

The settings catalog is intentionally allow-listed. It does not expose deployment secrets, provider credentials, unsupported provider switches, tax-engine behavior, or general-purpose feature flags. Expanding it requires a defined consumer, validation contract, scope/inheritance policy, backend enforcement, and audit behavior.

## API and authorization

- `GET /settings?scopeType=...&scopeId=...` returns supported, resolved values and their source scope.
- `PUT /settings/:key` writes a boolean override.
- `POST /settings/:key/reset` removes the local override.

Every route requires authentication and the existing `settings.READ` or `settings.UPDATE` capability at the requested scope. The backend resolves tenant lineage before capability evaluation and filters values by the resolved ancestor chain. The frontend is not an enforcement boundary.

Setting changes and audit events are written in one Sequelize transaction. Audit records identify the actor, setting key, scope, action, and boolean before/after state; no credentials or provider data are stored.

## Limitations

This is the first persistent feature-availability slice, not a complete settings administration module. The UI currently exposes only the two allow-listed ordering controls. Other existing restaurant/outlet settings continue to use their existing APIs and are not yet unified into a single hierarchy-wide settings workspace. Database-backed runtime and authenticated-browser acceptance must use a verified disposable target.
