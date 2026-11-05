# Zomato POS Integration — Partner Discovery Questionnaire

Thank you for supporting discovery for a potential POS integration. Please provide answers and documents through the approved partner channel. Please do not send live credentials, private keys, customer data, or other secrets in questionnaire responses; advise us of the approved secure process for any access material.

For each answer, please identify the applicable API/document version and date, environment (if relevant), and the technical or business owner who can confirm it. Where a topic is not applicable, please state that and the reason.

## 1. Eligibility and onboarding

1. Which eligibility criteria and measurement period apply, and what evidence is required? Does Zomato need to issue a written eligibility decision before implementation or testing?
2. Which version/date of the Critical Feature List is the acceptance baseline? Which features are required for initial testing, feature demo and pilot, and which (if any) are due after integration?
3. What onboarding forms and company information are required, and which steps require an NDA, commercial terms or other legal approval?
4. Who will be the technical point of contact and what are the product, operations, security and escalation contacts and supported hours?
5. How are POS/vendor, restaurant, store and outlet identifiers assigned and related? What is the supported mapping cardinality and lifecycle?

## 2. API access and security

6. Please provide the authorized, versioned API reference/OpenAPI specification, complete request/response schemas, examples and change/deprecation policy for all in-scope operations.
7. What authentication and authorization mechanisms apply to outbound API calls and inbound callbacks? Please provide header names, credential scope and environment separation in the approved secure documentation.
8. What is the approved process for credential issuance, secure delivery, storage expectations, rotation, revocation and incident response? Do not send credential values in this questionnaire.
9. What webhook verification rules apply, including signed content, raw-body handling, timestamp/replay protections, key identification/rotation and any source-network validation?
10. Which callback URLs, headers, domains, IP ranges, ports and protocols must be registered or allowlisted? Which party owns changes and environment-specific registration?

## 3. Webhook delivery and API operations

11. What acknowledgement status/body and response deadline are required for each callback type? What should happen for invalid authentication, invalid schema, unknown store, duplicate event, temporary failure and permanent failure?
12. What are delivery guarantees, retry schedule/backoff/max age, duplicate behavior and out-of-order behavior? Can an event ID be reused or arrive with changed content?
13. Which stable identifiers and uniqueness scopes apply to orders, events, stores, menu entities, variants/add-ons and delivery partners? What is their retention/lifecycle?
14. What idempotency keys or request identifiers are required for POS-to-Zomato requests? What timeout, rate limit/quota, throttling response and retry-after rules apply?
15. How are errors and support correlation handled? Which sanitized request IDs, diagnostics and event references should be retained or shared?

## 4. Orders and post-order operations

16. Please provide the complete order state model, valid transitions, source of truth, sequencing/version rules and reconciliation/status-fetch behavior.
17. What are order acceptance and rejection deadlines, and what exact confirm/reject calls, reason codes, messages and item identifiers are required, including item-out-of-stock rejection?
18. How should preparation time be supplied and updated? What are the required timing and state rules for ready, picked up, delivery-partner assignment and delivered notifications?
19. Please describe cancellation before/after acceptance, merchant-agreed cancellation, cancellation return flow, refunds/compensation and handling of late, duplicate or conflicting updates.
20. What delivery, rider, complaint, rating and contact-detail operations are supported? Which are mandatory for critical-feature acceptance, and what authorization, masking, privacy and retention rules apply?
21. What constitutes a bulk order, and how does requesting or assigning another delivery partner work? Which party makes and approves that operational decision?
22. Which customer, address, cooking instruction, no-cutlery, rider and other personal/sensitive fields are exchanged, for what purposes and under what retention/deletion rules?

## 5. Menu, catalog and outlet operations

23. Does menu submission replace a complete menu or patch it? How are processing results, moderation/on-hold state, item-level errors, retries and version conflicts reported?
24. How are external category, item, variant and add-on identities created, mapped, updated, merged and retired? Are vendor SKUs supported, or must IDs originate through menu publication?
25. Which menu fields and enumerations are required for dietary/meat/description tags, images, nutritional and serving information, analogue cheese/paneer declarations and GST 9(5)?
26. What are item/category/variant out-of-stock scopes, expiry/restoration and acknowledgements? What schedule/timezone/holiday rules govern category timings?
27. How are item/variant prices, packaging/delivery charges, taxes, discounts, rounding and PC guardrails calculated and reconciled? Which system is authoritative for customer bill and settlement?
28. What are the outlet open/closed/offline/serviceability states, delivery hours, temporary-closure rules and state ownership? Which changes can the POS make and how are conflicts resolved?
29. What is the supported Zomato Help Centre/live-support entry point and its authentication/session behavior? Is the Item Addition Panel and menu moderation notification required at launch or after integration?

## 6. Sandbox, certification and rollout

30. Is a partner sandbox/mock available? Please provide access procedure, environment base URLs, test-store provisioning, fixture catalog/orders and reset process through the approved channel.
31. What test suite and evidence are required for menu, order and outlet integration tests, end-to-end testing and feature demo? Who signs off each gate?
32. How are pilot stores selected and what are the success criteria, monitoring measures, rollback conditions and approval steps before gradual rollout?
33. What reliability, API latency, order fulfillment accuracy, uptime and on-call response definitions and measurement windows apply? Which operations contacts and escalation process are expected?
34. What ongoing support, change-notice, version compatibility, incident communication and audit/data deletion obligations apply after launch?

## Requested response format

For each question, please provide: answer or `not applicable` with reason; supporting document/API version and date; applicable environment; decision owner; and any prerequisite or approval. Please identify any answers that require a separate secure exchange rather than including sensitive values here.
