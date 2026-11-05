# Catalog Architecture

The backend catalog module lives under `server/src/modules/catalog/` and implements the restaurant-scoped menu management slice.

## Verified entities

- Menu
- MenuCategory
- MenuItem
- MenuItemVariant
- MenuItemPrice
- RestaurantCatalogPricing
- TaxCategory
- ModifierGroup
- Modifier
- MenuItemModifierGroup
- MenuItemAvailability

## Ownership model

- Menu belongs to a restaurant.
- MenuCategory belongs to a menu and may reference a parent category in the same menu.
- MenuItem belongs to a restaurant, menu, and category.
- MenuItemVariant belongs to a menu item.
- MenuItemPrice belongs to a menu item, may reference one of its variants, and may optionally be outlet-specific.
- RestaurantCatalogPricing selects the restaurant's pricing mode.
- TaxCategory belongs to a restaurant.
- ModifierGroup belongs to a restaurant.
- Modifier belongs to a modifier group.
- MenuItemModifierGroup links a menu item to a modifier group.
- MenuItemAvailability belongs to a menu item and may optionally be outlet-specific.

## Verified rules

- Menu code is unique within a restaurant.
- Only one default menu is allowed per restaurant.
- Category code is unique within a menu.
- Category parentage must stay within the same menu.
- Circular category relationships are rejected.
- Menu item SKU is unique within a restaurant.
- Menu item restaurant, menu, and category references must resolve consistently.
- Tax category code is unique within a restaurant.
- Modifier group code is unique within a restaurant.
- Modifier code is unique within a modifier group.
- A modifier group can only be attached once to a given menu item.
- Modifier group selection bounds are validated.
- Required modifier groups require at least one selection even if a legacy record has a zero minimum.
- Menu items with active variants require an active variant on non-aggregator orders; order items snapshot the selected variant's name and SKU.
- In `COMMON_WITH_OVERRIDES` mode, an effective outlet price takes precedence over the common price. `INDEPENDENT_OUTLET` mode requires an effective price for the selected outlet and never falls back to a common price.
- Outlet orders require an effective, explicitly available `MenuItemAvailability` assignment. Removing an assignment soft-deletes it so a later assignment can restore the record.
- Menu item prices may reference a variant and support restaurant-level pricing when `outletId` is null and outlet-specific pricing when `outletId` is set.
- Price and modifier list queries are constrained to the selected restaurant through their owning menu item/group; optional `menuItemIds` batching supports catalog-page price reads without exposing other restaurants' prices.
- Category and item search is applied by the persistence repositories before pagination.
- Menu item price dates must be valid and the price scope cannot contain overlapping active defaults.
- Menu item availability is separate from item status.
- `GET /api/v1/menu-items` in outlet context includes only explicitly assigned
  `MenuItemAvailability` records that are enabled and within their active
  availability window, before pagination. The POS consumes every page of this
  existing endpoint; unassigned, disabled, or out-of-window items are not
  exposed as selectable at that outlet.
- Orders snapshot menu item prices, modifier adjustments, and tax definitions at write time so historical orders do not recalculate against newer catalog data.

## Prompt 101-RV verification status

The 2026-11-03 verification run passed the backend TypeScript build, 58 focused
catalog/order/kitchen unit tests, 48 Angular menu/POS/orders/kitchen component
tests, and the Angular production build (with existing bundle/style budget
warnings). The outlet-availability test expectation was updated to match the
repository's explicit-assignment allow-list and availability-window behavior.
No PostgreSQL connection, migration, database-backed integration test, or
authenticated browser workflow was performed: the configured local database
was not established as disposable. A repository-managed Playwright harness is
present for restaurant/outlet administration, but it does not cover catalog
pricing, variants, modifiers, or POS order creation. CORE-02 remains
`PARTIALLY_IMPLEMENTED` pending runtime and authenticated-browser evidence;
these checks do not establish database persistence or acceptance.

Prompt 101-RV2 did not proceed beyond its read-only preflight. The proposed
`localhost:5432/dinemitra_catalog_acceptance` / `dinemitra_test` identity was
not connected or independently verified because the required
`DINEMITRA_CATALOG_ACCEPTANCE_DB_*` variables were absent from the tool
environment on two checks. No schema or fixture state was changed. CORE-02
remains partial.

## Persistence notes

- The catalog migration uses foreign keys and scoped uniqueness constraints for restaurant, menu, item, and modifier codes.
- PostgreSQL partial uniqueness is used for default menu protection.
- PostgreSQL constraints also validate menu item price ranges, non-negative pricing, tax rate non-negativity, and modifier-group selection bounds.

## API surface

The documented catalog routes are the actual implemented backend routes:

- `GET /api/v1/menus`
- `GET /api/v1/menus/{id}`
- `POST /api/v1/menus`
- `PATCH /api/v1/menus/{id}`
- `GET /api/v1/menu-categories`
- `GET /api/v1/menu-categories/{id}`
- `POST /api/v1/menu-categories`
- `PATCH /api/v1/menu-categories/{id}`
- `GET /api/v1/menu-items`
- `GET /api/v1/menu-items/{id}`
- `POST /api/v1/menu-items`
- `PATCH /api/v1/menu-items/{id}`
- `GET /api/v1/menu-items/{id}/pos-options`
- `GET /api/v1/menu-items/{id}/variants`
- `POST /api/v1/menu-items/{id}/variants`
- `PATCH /api/v1/menu-item-variants/{variantId}`
- `GET /api/v1/menu-items/{id}/modifier-groups`
- `POST /api/v1/menu-items/{id}/modifier-groups`
- `DELETE /api/v1/menu-items/{id}/modifier-groups/{modifierGroupId}`
- `GET /api/v1/menu-items/{id}/availability`
- `PUT /api/v1/menu-items/{id}/availability`
- `PUT /api/v1/menu-items/{id}/availability/bulk`
- `DELETE /api/v1/menu-items/{id}/availability/{outletId}`
- `GET /api/v1/catalog/pricing-mode`
- `PATCH /api/v1/catalog/pricing-mode`
- `GET /api/v1/menu-item-prices`
- `POST /api/v1/menu-item-prices`
- `PATCH /api/v1/menu-item-prices/{id}`
- `GET /api/v1/tax-categories`
- `GET /api/v1/tax-categories/{id}`
- `POST /api/v1/tax-categories`
- `PATCH /api/v1/tax-categories/{id}`
- `GET /api/v1/modifier-groups`
- `GET /api/v1/modifier-groups/{id}`
- `POST /api/v1/modifier-groups`
- `PATCH /api/v1/modifier-groups/{id}`
- `GET /api/v1/modifiers`
- `GET /api/v1/modifiers/{id}`
- `POST /api/v1/modifiers`
- `PATCH /api/v1/modifiers/{id}`

List endpoints use the shared `data` plus `pagination` envelope. Mutation endpoints use `data` plus an optional `message` field.
