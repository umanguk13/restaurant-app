# Prompt 044 CRM Engagement Final Acceptance

## Status

**PARTIAL**. The schema, CRM APIs, controlled segment evaluator, campaign preparation and state transitions, persisted idempotency, audit hooks, and focused tests are implemented. Full security, concurrency, rollback, and final authenticated runtime matrices are not verified.

## Environment and migration

- PostgreSQL 18.6, `localhost:5432`.
- Database: `restaurant_crm_engagement_044`.
- Migration `023-create-crm-engagement`: up/down/up PASS; final migration status applied.
- Direct schema inspection: PASS, 12 expected CRM tables and 123 constraints; no duplicate memberships or audience members.

## Implemented entities

`customer_segments`, `customer_segment_rules`, `customer_segment_memberships`, `campaigns`, `campaign_audiences`, `campaign_audience_members`, `customer_communication_preferences`, `campaign_templates`, `campaign_messages`, `campaign_deliveries`, `campaign_events`, and `campaign_suppression_rules`.

## Implemented API families

- Segment list/create/get/update, activate/deactivate/archive, calculate, list/add/remove members.
- Campaign list/create/get/update, prepare, schedule/start/pause/resume/complete/cancel.
- Template list/create/get/update/activate/deactivate.
- Customer communication preference read/update.
- Engagement analytics summary.

## Verified evidence

- Backend TypeScript build: PASS.
- Focused segment evaluator/OpenAPI tests: PASS, 2 suites and 3 tests.
- Earlier authenticated PostgreSQL HTTP run: segment creation/calculation returned 201/200 and selected 2 known qualifying customers; preference update 200; template/campaign creation 201; campaign prepare 201; schedule/start 200; analytics 200.
- Complete audience suppression/delivery rows were not verified in that run; the final clean database currently has no seeded workflow data.
- Full backend regression: 73 suites total, 62 passed, 11 skipped, 0 failed; 264 tests total, 173 passed, 91 skipped, 0 failed.
- Client build: PASS with existing bundle-size/style warnings.
- Touched-file diagnostics: PASS.

## Not verified

- Final clean-database authenticated campaign workflow after the last schema/runtime changes.
- Full authentication, capability, tenant/workspace/restaurant/outlet isolation matrices.
- Template rendering and explicit opt-out suppression with direct row verification.
- Campaign audience snapshot immutability after segment changes.
- Concurrency for segment calculations, campaign preparation/start/pause, and membership mutations.
- Failure-injection rollback and idempotency replay/conflict coverage for all commands.
- Notification integrations, which are intentionally not wired to external delivery.
- Full analytics metric set, date/channel/outlet filtering, OpenAPI parity, and comprehensive post-runtime integrity.

## Remaining limitations

External messaging providers and schedulers are intentionally not implemented. `CUSTOMER_TAG` has no backing source domain and resolves to a controlled null expression. CRM audience/ownership is restaurant-scoped; outlet-level segmentation is not fully supported. Prompt 044 remains PARTIAL until the unverified runtime acceptance gates pass.
