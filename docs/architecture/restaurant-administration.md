# Restaurant Administration

Restaurant administration is a backend-only configuration surface that sits under the existing tenancy hierarchy.

## Ownership

- Restaurant-level configuration belongs to `Restaurant`.
- Outlet-specific configuration belongs to `Outlet`.
- Notification preferences belong to the restaurant owner scope.

## Settings Resources

- Restaurant settings are singleton per restaurant.
- Outlet settings are singleton per outlet.
- Notification settings are singleton per restaurant.

## Configuration Groups

- business hours
- service toggles
- tax defaults
- receipt defaults
- order-number defaults
- KOT defaults
- online ordering defaults
- QR/table defaults
- notification preferences

## Design Notes

- The configuration layer does not replace tenancy records.
- The settings layer stores operational defaults and presentation preferences.
- The settings layer reuses the existing authorization and audit infrastructure.