# CRM Engagement Foundation

Prompt 044 adds tenant-owned customer segments, controlled segment rules and memberships, campaigns, audience snapshots, communication preferences, templates, prepared messages, provider-neutral delivery records, suppression history, campaign events, and event-derived engagement analytics. Customer, order, and loyalty records remain owned by their existing modules.

## Segments

Dynamic segment rules use an allowlisted field map and parameterized SQL comparisons; arbitrary SQL and unknown fields are rejected. Dynamic calculation replaces rule-derived memberships transactionally. Manual membership is limited to static segments and each customer is unique within a segment.

Supported order, customer, feedback, and loyalty fields are explicitly mapped. `CUSTOMER_TAG` currently resolves to a controlled null expression because no customer-tag source table is registered in this module; it does not execute arbitrary SQL.

## Campaigns

Campaign preparation creates one database-enforced audience snapshot per campaign. Segment membership changes do not rewrite that snapshot. Customers without an explicit channel marketing opt-in are retained as `SUPPRESSED` with reason `MARKETING_OPT_OUT`. Template rendering supports a fixed set of variables and rejects unknown tokens.

Starting a campaign creates provider-neutral `PENDING` delivery rows and records events; it does not send external messages. The `CampaignDeliveryProvider` interface defines future prepare/send/cancel boundaries.

## Limits

No external provider integrations, scheduled job runner, automatic campaign delivery, AI targeting, or arbitrary nested segment expressions are implemented. Outlet segmentation and outlet-level audience delivery are limited because CRM records and segment membership are restaurant-owned.
