# Prompt 067-R2 - PO Draft Save and Browser Acceptance

## 1. Final status

**COMPLETE** for the supported Inventory/Procurement acceptance requested by Prompt 067-R2.

Save Draft was reproduced failing before application changes, corrected, and exercised through the authenticated production Angular/PWA UI against the compiled backend and real PostgreSQL. The supported purchasing, receiving, inventory, movement-detail, authorization, context-switch, capability-revocation, and logout scenarios were executed. Prompt 068 was not started.

Acceptance used a private PostgreSQL 18 cluster on loopback port 55467, a uniquely named disposable browser database, the compiled API on port 3067, and the production client on port 4367. All 33 current migrations were applied. Runtime client configuration explicitly disabled API mocks. Business responses came from the real API; a one-shot proxy delay held an actual response unchanged for stale-context testing.

The status does not imply that every optional backend runtime suite, realtime delivery, or offline/PWA behavior was tested. Those limitations and the actual skips are recorded below.

## 2. Verified root cause

The original draft save failed in the **client capability gate before service invocation**, not in the click binding, form submission, PATCH construction, backend authorization, or response handling.

The editor called the synchronous `has()` / `canForScope()` capability check. After the capability service's 30-second cache TTL expired, that check returned false while scheduling an asynchronous refresh. The save handler silently returned and did not resume when authorization finished loading. Editor opening used the same gate.

Evidence collected before application changes:

| Observation | Actual result |
|---|---|
| Selected order | PO-000001, `e2714c68-175f-4659-a377-eadf95665d6f`, DRAFT |
| Restaurant | `cef3181b-48e7-4469-9a0c-3667568554b5` |
| Outlet A1 | `c3e58917-baba-454b-93a4-abb766601e4a` |
| User | Synthetic authenticated operator with effective PO UPDATE permission |
| Form | Valid, dirty, touched |
| Save button | Enabled before clicking |
| DOM events | `click`, then `submit` |
| Mutation | No PATCH request; consequently no update response |
| Feedback | No validation/server error and no success alert |
| Fresh-capability comparison | The original editor did issue PATCH and receive HTTP 200 |
| Deterministic expired-cache reproduction | Advancing the browser clock past TTL produced capability-refresh GETs for OUTLET, RESTAURANT, and ORGANIZATION, but zero PATCH requests |

The fresh-versus-expired comparison, real network evidence, and failing DOM-submit regression distinguish this from a generally unauthorized user or invalid form. The original unsaved values did not become canonical merely because submit fired.

Additional tightly coupled defects verified during acceptance:

- Angular numeric inputs supply numbers. Shipping must be serialized as a decimal string for the existing update schema; blank unit cost must not become an unintended zero.
- Immutable line updates recreated line input nodes without stable tracking, interfering with multi-character entry.
- The backend accepted negative shipping even though the editor rejected it.
- Explicit nulls for expected delivery date, notes, and terms were replaced by old values in both the update use case and repository. The runtime regression failed with the old values before both assignments were corrected.
- A consumed Inventory handoff retained source-outlet query parameters. Shell recreation could process them again and select A1 after switching to A2. Removing the transient parameters after successful prefill corrected this.

## 3. Source files changed

Only these application/test files were changed during this continuation:

| File | Purpose |
|---|---|
| [procurement-crud.component.ts](../../client/src/app/features/procurement/procurement-crud.component.ts) | Await UPDATE authorization; protect duplicate saves; validate/serialize draft values; canonical refresh; stable line tracking; context/destruction guards; consume transient handoff parameters |
| [procurement-crud.component.html](../../client/src/app/features/procurement/procurement-crud.component.html) | Bind the actual NgForm; disable invalid/pristine/saving/unauthorized Save; show validation; retain input nodes; disable conflicting detail actions during save |
| [procurement-crud.component.spec.ts](../../client/src/app/features/procurement/procurement-crud.component.spec.ts) | Actual editor/form/HTTP regressions and context/handoff/destruction coverage |
| [procurement-api.service.spec.ts](../../client/src/app/features/procurement/procurement-api.service.spec.ts) | Existing PATCH contract, canonical totals, and error propagation |
| [use-cases.ts](../../server/src/modules/procurement/application/use-cases.ts) | Reject negative shipping; distinguish omitted nullable headers from explicit null |
| [repositories.ts](../../server/src/modules/procurement/infrastructure/repositories.ts) | Persist explicit null for those three PO header fields |
| [procurement.postgres.runtime.test.ts](../../server/tests/integration/procurement.postgres.runtime.test.ts) | Real authenticated HTTP/PostgreSQL draft, lifecycle, authorization, cost, movement, audit, concurrency, and rollback coverage |

This report is the directly related documentation update.

The repository already contained extensive dirty/untracked completed work. Final inspection did not attribute that work to this continuation or revert it. No Customer, Payments, Orders, Kitchen, or other business-domain source was edited here. No endpoint or lifecycle state was added. Build budgets were unchanged. No commit was created.

## 4. Fix and regression coverage

Editor opening and saving await `loadForScope('OUTLET', outletId)` before evaluating the existing effective UPDATE capability. Busy state covers authorization loading and the mutation. Repeated clicks/submits while busy cannot issue another PATCH.

The actual template form supplies validity/pristine state. Invalid data is rejected with feedback. Authorization refresh failure, denied permission, PATCH failure, and canonical-detail reload failure produce useful errors rather than silent returns or success-shaped responses. Success appears only after the confirmed update and canonical detail GET; editor/list state is refreshed from server data.

Generation checks reject earlier-context callbacks. Destruction invalidates the generation, including a pending authorization refresh. Existing lifecycle, supplier ownership, tenant ownership, and backend authorization remain enforced.

Regression evidence:

- Before the save fix: **10 passed, 1 failed**. The new rendered-form test reported that `loadForScope` was never called, busy stayed false, and the expected PATCH did not exist.
- Immediately after the fix: **11 passed, 0 failed**, including that same regression.
- Final focused suite: **19 passed, 0 failed, 0 skipped**: 17 component cases and 2 API service cases.
- Interaction coverage includes actual Save/form submission and resulting HTTP request, expired authorization refresh, duplicate submission, invalid/pristine state, string shipping payload, denial/server-error feedback, context change, destruction, and handoff URL consumption.
- Final PostgreSQL Procurement suite: **9 passed**. It covers nullable clearing, authoritative totals, invalid/forged values, foreign ownership, read-only/context denial, lifecycle, posting, replay/duplicates, cancellation, concurrency, and rollback.

## 5. Actual editor Save Draft request and response

This request was produced by the rendered editor's Save Draft action, not a manually issued API PATCH.

```http
PATCH /api/v1/procurement/purchase-orders/e2714c68-175f-4659-a377-eadf95665d6f
x-restaurant-id: cef3181b-48e7-4469-9a0c-3667568554b5
x-outlet-id: c3e58917-baba-454b-93a4-abb766601e4a
```

```json
{
  "supplierId": "5d8f1d68-488b-499b-9cb1-c774511ec1a8",
  "orderDate": "2026-10-14",
  "expectedDeliveryDate": "2026-10-14",
  "currencyCode": "USD",
  "shippingAmount": "2.5",
  "notes": "R2 canonical header",
  "termsAndConditions": null,
  "items": [{
    "inventoryItemId": "87a29d6c-a6e7-4db5-ba05-b068b4073d26",
    "unitId": "ebf18d7e-fd52-44e9-b9e1-eccaec4744a4",
    "orderedQuantity": "6",
    "unitCost": "5",
    "discountAmount": "0",
    "taxAmount": "0",
    "notes": "R2 canonical line"
  }]
}
```

HTTP **200** response, relevant exact fields excerpted from the captured body:

```json
{
  "data": {
    "id": "e2714c68-175f-4659-a377-eadf95665d6f",
    "status": "DRAFT",
    "subtotal": "30",
    "shippingAmount": "2.5",
    "totalAmount": "32.5",
    "notes": "R2 canonical header",
    "termsAndConditions": null,
    "items": [{
      "id": "e7ee4323-a7e8-41f0-bd75-ae04859407e9",
      "orderedQuantity": "6.000000",
      "unitCost": "5.000000",
      "totalAmount": "30.000000",
      "notes": "R2 canonical line"
    }]
  },
  "message": "Purchase order updated"
}
```

The form was valid/dirty and Save enabled. Two click/submit pairs were deliberately dispatched while saving; **exactly one PATCH** was observed. The captured page-error list was empty. A negative quantity disabled Save and displayed the positive-quantity/non-negative-cost validation message.

The final artifact was also exercised on PO-000002, `27dd6225-3e73-4b14-932b-e1deeef23b49`: actual editor PATCH returned **200**, saving quantity 11, unit cost 5, shipping 3.25, notes `R2 final artifact`, terms `Net 30`, and expected delivery `2026-10-20`. Server total was **58.250000**.

A subsequent actual editor save cleared expected delivery, notes, and terms with explicit nulls. That PATCH returned **200**, and reopening showed all three fields empty. This verified the final compiled backend's nullable-header correction through the UI as well as PostgreSQL.

## 6. Canonical persisted purchase-order evidence

PO-000001 was closed/reopened and the page reloaded after the draft edit. Canonical UI/API values and PostgreSQL agreed:

| Field | Persisted value |
|---|---|
| Notes | `R2 canonical header` |
| Line notes | `R2 canonical line` |
| Quantity / unit cost | `6.000000` / `5.000000` |
| Line total / shipping / PO total | `30.000000` / `2.500000` / `32.500000` |

Final database inspection also confirmed:

- PO-000001 was APPROVED again after its posted receipt was cancelled; received quantity returned to 0.
- PO-000002 was RECEIVED after the second lifecycle journey; ordered/received quantity was 11/11, unit cost 5, line total 55, shipping 3.25, and PO total 58.25.
- PO-000002's expected delivery, notes, and terms remained null.
- GRN-000001 was CANCELLED and GRN-000002 was POSTED.
- Server totals were authoritative. Runtime tests rejected forged totals and invalid values without changing canonical data.

## 7. Procurement-to-Inventory production-browser results

| Scenario | Executed result |
|---|---|
| Real sign-in and context | Synthetic operator authenticated through the login UI; authorized restaurant and A1 selected in the real shell |
| Inventory beyond 100 | 125 server-backed records across 7 pages; pages 2-6 each contained 20 rows and page 7 contained 5 |
| Canonical stock detail | Real detail GET and UI showed outlet, quantities, average cost, last movement, and balance version |
| Supplier edit | Existing supplier edited through UI; HTTP 200; supported contact-person value persisted |
| Draft creation/edit/save | PO-000001 created through UI and saved as described above |
| Initial lifecycle | UI submit, approve, receipt creation, and receipt posting succeeded; stock 20 -> 26 and average cost 2.692307 |
| Duplicate posting | Original posting key replay returned 200; a different-key repeat returned 400; no second posting movement |
| Noneditable draft update | Attempt against a noneditable PO state returned 400 |
| Receipt cancellation | Actual UI cancellation returned 200/CANCELLED and reversed stock 26 -> 20 with an attributed cancellation movement |
| Low-stock handoff | Inventory 124 reorder point 25/quantity 10 configured through UI; LOW alert opened and followed to Procurement with correct item/quantity prefill |
| Final-artifact lifecycle | PO-000002 submit 200/SUBMITTED; approve 200/APPROVED; receipt creation 201/DRAFT; posting 200/POSTED |
| Return to Inventory | Real canonical stock GET returned 200, quantity 31 and average cost 3.064515; UI displayed quantity 31 and cost 3.0645 |

Final posting evidence:

```http
POST /api/v1/procurement/goods-receipts/8e8508e1-fdc2-456a-b260-99b5034776ee/post
Idempotency-Key: 550deb2a-8145-4a49-8fc0-555b79b07b9f

{}
```

The captured **200** body contained `message: "Goods receipt posted"`, receipt `GRN-000002`, status `POSTED`, PO `27dd6225-3e73-4b14-932b-e1deeef23b49`, and accepted quantity/unit cost `11.000000` / `5.000000`.

PostgreSQL agreed with the final Inventory response:

| Persistence evidence | Value |
|---|---|
| Stock item | `87a29d6c-a6e7-4db5-ba05-b068b4073d26` |
| Quantity on hand / available / reserved | `31.000000` / `31.000000` / `0.000000` |
| Average cost / balance version | `3.064515` / `4` |
| Posting movement | `0f4d7f20-1a2b-4146-8e9e-d71806c2dec4` |
| Type / quantity / unit cost / total cost | PURCHASE_RECEIPT / 11 / 5 / 55 |
| Balance before / after | 20 / 31 |
| Reference | GOODS_RECEIPT / `8e8508e1-fdc2-456a-b260-99b5034776ee` |
| Actor | Synthetic operator `05c9a417-9e79-47a8-bd53-1940b157adaa` |
| Audit | GOODS_RECEIPT_CREATED and GOODS_RECEIPT_POSTED for GRN-000002; corresponding PO create/update/submit/approve records |

The first posting produced `(20 * 2 + 6 * 5) / 26 = 2.692307` under the established six-decimal arithmetic. Cancellation retained the existing truncation behavior, leaving 20 units at cost 1.999999. The second posting therefore produced `(20 * 1.999999 + 11 * 5) / 31`, truncated to **3.064515**, not a calculation using an assumed exact reset to 2. No costing behavior was changed.

The final fresh PostgreSQL suite verified concurrent distinct-key posting produced one success and one rejection, plus over-receipt/failed-command rollback with no partial stock, movement, audit, or persisted failed idempotency mutation.

## 8. Movement-detail browser results

Both the original receipt movement and final GRN-000002 movement were opened through Inventory's actual movement control. Canonical detail GETs returned **200**.

The final detail returned movement `0f4d7f20-1a2b-4146-8e9e-d71806c2dec4`, quantity 11, unit cost 5, total cost 55, balances 20 -> 31, actor/outlet, and the GOODS_RECEIPT reference above. The original detail also displayed the supported source-receipt link. These were canonical detail requests, not just values inferred from list rows.

## 9. Authorization, context, revocation, and logout

| Scenario | Actual result |
|---|---|
| Ordinary A1 -> A2 switch | PO detail/list and outlet Inventory rows cleared; old A1 data did not remain visible |
| Handoff-context switch | Consumed URL became `/procurement/new?section=purchase-orders`; correct item and `10.000000` quantity stayed prefilled; switching selected A2 and showed zero old PO rows rather than reselecting A1 |
| In-flight context switch | Actual A1 canonical PO response held 8 seconds; switched to A2 before delivery; subsequent A1 HTTP 200 did not repopulate A2 detail/list |
| Restricted direct route | Authenticated user without Users capability navigated directly to `/users`; redirected to `/forbidden`, with no Users feature DOM |
| Restricted PO mutation | Read-only synthetic user's real direct PATCH returned 403 |
| Restricted Inventory mutation | Real restricted login returned 200; direct stock adjustment returned 403/FORBIDDEN |
| Forged context | Forged outlet/restaurant requests returned 403; PostgreSQL runtime coverage also denied cross-restaurant access and foreign ownership |
| Capability revocation | Deleted only the synthetic operator role's four PO UPDATE grants in the owned browser DB; refreshed via A2 -> A1 selection; DRAFT Edit control disappeared and the same operator's direct PATCH returned 403 |
| Restricted UI session | Actual UI login returned 200; read-only Procurement UI exposed no creation/submit/approve/post mutation controls |
| Logout | Actual Sign out returned 200 with `{"data":{"revoked":true},"message":"Logged out"}` |
| Sensitive-state cleanup | Local/session storage keys empty; Inventory/Procurement feature DOM count 0; shell tenant selector count 0 |
| Protected route after logout | Direct `/procurement` navigation redirected to `/login?returnUrl=%2Fprocurement` |

Direct API mutations above were negative authorization/lifecycle tests, not substitutes for the positive editor Save Draft or receipt UI operations.

## 10. Test and build totals

Final results, after all corresponding fixes:

| Validation | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Focused Angular editor interaction + API service | 19 | 0 | 0 |
| Full Angular suite, ChromeHeadless | 149 | 0 | 0 |
| Procurement PostgreSQL runtime | 9 | 0 | 0 |
| Inventory PostgreSQL runtime | 20 | 0 | 0 |
| Inventory recipes PostgreSQL runtime | 8 | 0 | 0 |
| Authorization/context PostgreSQL runtime | 8 | 0 | 0 |
| Combined fresh PostgreSQL run | 45 | 0 | 0 |
| Full backend Jest | 244 | 0 | 176 |

The backend full run contained **78 passed suites, 24 skipped suites, 102 total**. Existing opt-in runtime suites remain gated in that invocation. The four requested PostgreSQL suites were separately enabled and executed against the fresh `_final3` database; their counts overlap the full suite and must not be added as unique-test totals.

Commands used:

```text
npm test -- --watch=false --browsers=ChromeHeadless
npm test -- --watch=false --browsers=ChromeHeadless --include=client/src/app/features/procurement/*.spec.ts
npm run server:test -- --json --outputFile=<session evidence path>
npm run server:test -- --runTestsByPath <the four PostgreSQL test paths>
npm run server:build
npm run build:client:pwa
```

The runtime invocation explicitly set PROCUREMENT_RUNTIME, INVENTORY_RUNTIME, INVENTORY_RECIPE_RUNTIME, and AUTH_CONTEXT_RUNTIME, plus their database URLs, to the owned fresh database. It ran after compiled migrations; PostgreSQL confirmed 33 applied migrations.

- **Backend TypeScript build:** passed, exit 0, including final repository fix.
- **Angular production/PWA build:** passed, exit 0, after final client changes; service-worker artifact generated.
- **Editor/source diagnostics:** no errors in the changed TypeScript application/test files.
- **Existing build warnings:** initial bundle 873.61 kB against 500 kB warning budget; Orders stylesheet 5.07 kB, POS 5.54 kB, Online Ordering 5.22 kB, Inventory 5.62 kB against 5 kB warning budgets. No budgets were raised.

Earlier failing nullable-header runtime attempts are retained as diagnostic evidence, not counted as a passing final run. After fixing the repository as well as the use case, the final Procurement 9/9 and fresh combined 45/45 runs passed.

## 11. Remaining limitations and evidence retention

- Realtime was explicitly disabled in the disposable API harness. The browser logged WebSocket handshake 503 warnings. This report does not certify realtime delivery.
- Full page/PWA transitions intermittently logged 504 resource failures; subsequent authenticated context/business requests and the required workflows succeeded. No claim of an entirely clean browser console is made.
- Some early automation waits used incorrect selectors or matched the source Inventory URL before navigation. Those attempts were not marked passed. Corrected handoff waits verified the Procurement URL, removed parameters, actual prefill, and subsequent A2 selection. One logout response-body read failed after a full navigation; final logout was repeated and its body captured before navigation.
- The initial receipt-post automation observed the successful response but later timed out on an Inventory selector. Final GRN-000002 acceptance captured the complete posting response separately, then captured Inventory/canonical movement results.
- Procurement's existing item-choice load remains capped at its first 100 records. Inventory pagination beyond 100 was verified; Procurement selector paging was not added. Inventory 124 was supported/selectable and used for the lifecycle.
- Optional runtime domains outside the requested four suites were not enabled; the 176 full-Jest skips are disclosed rather than treated as passes.
- No unsupported lifecycle behavior was invented. Receipt cancellation, replay/duplicate rejection, and concurrency were supported and actually verified; none required a CONTRACT_LIMITED substitution.

Raw generated evidence and logs are retained in the session's `files` directory, including:

```text
reproduction-original-browser.json
reproduction-expired-browser.json
save-draft-browser.json
final-save-browser.json
null-clear-browser.json
handoff-context-browser.json
revocation-browser.json
lifecycle-final-browser.json
stock-final-browser.json
canonical-final-db.log
canonical-po-final-db.log
before-angular.log
after-angular.log
focused-angular-final.log
full-angular-final.log
full-jest-final.json
runtime-final3.json
backend-build-final.log
production-build-final.log
```

Essential requests, responses, identifiers, counts, and canonical values are embedded in this report so the conclusion does not depend on reopening machine-local temporary tool output. Authentication tokens and credentials are not included.

## 12. Cleanup confirmation

Cleanup was executed and verified:

- Stopped owned compiled API session `r2-api-final` and static/proxy session `r2-static-delayed`; earlier original sessions had already been stopped.
- Dropped exactly these six owned disposable databases:
  - `restaurant_prompt067r2_75ae78af_browser`
  - `restaurant_prompt067r2_75ae78af_runtime`
  - `restaurant_prompt067r2_75ae78af_runtime2`
  - `restaurant_prompt067r2_75ae78af_final`
  - `restaurant_prompt067r2_75ae78af_final2`
  - `restaurant_prompt067r2_75ae78af_final3`
- Querying the owned database-name prefix returned **0 rows**.
- Stopped the private PostgreSQL cluster with its exact session cluster directory; `pg_ctl` confirmed server stopped.
- Verified **no listeners on ports 3067, 4367, or 55467**.
- Removed the stopped private cluster data directory and the three explicitly named owned temporary harness files; retained browser/test evidence.
- No production, shared, or fallback database was used or modified. No unrelated process was terminated.

Prompt 067-R2 is closed. Prompt 068 remains unstarted.
