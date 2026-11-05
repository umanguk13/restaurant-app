# Online Ordering & QR Ordering UX Foundation

## Objective

This foundation adds a frontend-only customer ordering experience grounded in the existing restaurant platform. It connects the restaurant, menu, cart, checkout, and order-tracking concepts already established in the app without introducing backend ordering APIs or real payment integrations.

## Customer ordering flow

The customer journey is represented as:

- restaurant landing
- menu browsing
- item detail and modifiers
- cart review
- checkout
- order confirmation
- order tracking

## QR ordering flow

The QR path is represented with restaurant, outlet, and table context so customers can be placed into a dine-in ordering flow without separate manual setup.

## Reuse of existing concepts

The work intentionally reuses the existing restaurant/outlet context, menu structure, and order-oriented operational model instead of creating a duplicated business model.

## Future backend contract

The frontend is designed to align with future public API contracts such as:

- GET /public/restaurants/:slug
- GET /public/restaurants/:restaurantId/menu
- POST /public/orders
- GET /public/orders/:orderNumber
- GET /public/tables/:tableId/ordering-context

These remain documentation only.

## Security and non-goals

This UX intentionally does not implement real payment gateways, QR generation backends, public auth, or real-order validation. It is a presentation architecture only.
