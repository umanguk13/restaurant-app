# Inventory Recipes and Theoretical Consumption

Recipes are versioned per menu item and outlet. A draft can be edited; activating a draft archives any previous active version for the same menu item and outlet. Recipe components retain their unit conversion metadata and converted base quantity.

`POST /inventory/recipes/{id}/preview` calculates ingredient quantities for a requested number of menu-item yields. It is a read-only calculation: it does not create stock movements, alter balances, reserve inventory, create purchase orders, or write an audit event.

Recipe reads, management, and previews use separate outlet capabilities: `inventory-recipes.READ.OUTLET`, `inventory-recipes.MANAGE.OUTLET`, and `inventory-recipes.PREVIEW.OUTLET`. Tenant scope is derived from authenticated request context, not request payload fields. Recipe changes write their audit record in the same database transaction as the mutation.

Component unit conversion follows the restaurant's active `inventory_units` conversion chain. Units must share a conversion root and unit type; no cross-dimension conversion or density assumption is made. Preview quantities include the configured waste percentage and are calculated with fixed-scale decimal arithmetic.

These APIs and the Inventory Recipes workspace do not connect recipes to Orders, KOT, POS, or KDS stock consumption.
