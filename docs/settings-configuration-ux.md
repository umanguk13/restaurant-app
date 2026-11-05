# Settings & Platform Configuration UX Foundation

## Objective

This document records the original frontend-only configuration concept and its current bounded implementation. The active Settings route is now API-backed for the supported ordering availability controls. Existing restaurant, outlet, and notification configuration remains on its established restaurant-admin APIs; the broader category layout below is historical design intent, not a claim that those settings are all implemented in this screen.

## Historical information architecture

The `/settings` workspace is organized by category:

- General
- Restaurant
- Outlets
- POS & Orders
- Kitchen
- Menu
- Inventory
- Customers & Loyalty
- Payments
- Notifications
- Tax & Billing
- Users & Access
- System

This structure is intentionally expandable and keeps the UI consistent with the shell and the existing platform domain layout.

## Current supported scope and inheritance

`features.onlineOrderingEnabled` and `features.qrOrderingEnabled` are persistent boolean overrides. They resolve through Organization → Workspace → Restaurant → Outlet; an inherited false restriction cannot be overridden below. Existing restaurant/outlet operational settings remain the source of truth for enabling ordering channels. Currency, tax, credentials, and deployment-only switches are not exposed by the new catalog.

## Historical mock-state scope

The configuration UX distinguishes between platform defaults, restaurant-level values, and outlet-level overrides. A value may be:

- Complete
- Inherited
- Overridden
- Needs attention

The original design used mock settings state to represent future configuration architecture without persistence. That seed state has been removed from the active routed Settings screen.

## Features included

- Searchable settings list
- Category navigation
- API-backed availability update and reset actions
- Configuration status summary
- Restaurant/outlet-aware mock config state
- Reusable settings form pattern for future extension

## Implemented backend contract

The active Settings route uses the authenticated, scope-authorized settings API:

- GET /settings?scopeType=...&scopeId=...
- PUT /settings/:key
- POST /settings/:key/reset

The backend validates the supported key/value shapes, resolves tenant lineage, enforces capabilities and inherited restrictions, and records changes in the audit log.

## Non-goals

This prompt does not implement:

- broad settings persistence beyond the explicitly supported ordering availability controls
- database tables or ORM models
- payment gateway config
- printer integration
- notification provider integration
- tax engine logic
- unification of existing restaurant/outlet settings into one UI
- MFE runtime changes
