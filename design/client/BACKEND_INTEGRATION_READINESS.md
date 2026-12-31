# Backend integration readiness

This document records the frontend boundary and the decisions required before
implementing API endpoints. It follows `MIGRATION_AUDIT.md`: do not infer
authentication, persistence, uploads, or domain behavior from prototype UI.

## Current decision

Backend integration is deferred. Keep API routes, persistence, and report
submission disabled until product, backend, and privacy/security owners approve
the contracts recorded below. The open gates are intentional and do not block
the continued frontend preview migration.

## Current frontend boundary

- The Next app has no API calls or backend implementation.
- Reporting submitters intentionally return a not-connected error.
- Cart state is in-memory and storefront-local; cart persistence and checkout
  are not specified.
- Delivery, order status, account, and support screens remain prototype-only.
- The only client configuration introduced here is the public API origin,
  `NEXT_PUBLIC_API_BASE_URL`. It may contain an origin/path but no secret.
- Database credentials and private service credentials belong only in the
  server environment of a future backend.

Copy `.env.example` to a local environment file when an API is available. A
blank value is valid and means API integration remains disabled. Avoid adding
real credentials or deployment-specific values to version control.

## React reporting form readiness

The current form controls are preview-side behavior, not an approved API
validation contract. Keep the distinction explicit when these flows are
connected:

| React form behavior | Current implementation | Contract decision before service integration |
|---|---|---|
| Problem category | Controlled radio selection from `missing`, `wrong`, `damaged`, `late`, and `other`; defaults to `missing`. | Confirm accepted values and whether a selection is required. The server must validate the submitted value. |
| Descriptions | Optional textareas cap input at 500 characters and trim text before invoking the submitter. | Confirm max length, whitespace/empty handling, and any content rules for each report. |
| Problem photo | One optional file input advertises `image/*`; no size, decoded-content, storage, or retention checks are implemented. | Decide whether photos are supported, accepted formats, size limits, upload transport, access, and retention. Do not treat the browser `accept` hint as validation. |
| Unauthorized-order confirmation | A controlled checkbox is checked before the submitter is called. The preview has no order identifier or lookup data. | Confirm the identity/lookup flow and what server evidence authorizes a report. Keep server checks authoritative. |
| Submission states | Forms show local pending, success, or error feedback. The routes currently inject a submitter that rejects as unavailable, so no report-success state is reachable in normal app use. | Define success response semantics, duplicate/retry behavior, stable error codes, and which messages can safely be shown to the user. |

Resolve these decisions with product, backend, and privacy/security owners before
replacing the unavailable submitters. Client-side constraints can improve the
form experience, but they do not replace server-side validation or become
server guarantees by appearing in React controls.

## Contract decisions required

No endpoint path or payload is committed until its product behavior is
confirmed. Complete this table with product and backend owners before wiring a
service function:

| Operation | Frontend evidence | Contract decisions still required |
|---|---|---|
| Catalog/storefront | Store and menu are currently static UI data. | Source of truth, identifiers, availability/pricing rules, pagination/cache behavior, and response shape. |
| Cart/checkout | Add-to-cart only updates local summary; checkout is not migrated. | Cart lifetime, guest/account behavior, price authority, mutation semantics, idempotency, payment boundary, and error cases. |
| Delivery details | Prototype collects address/contact fields. | Required fields, address validation, authorization, retention/deletion, and whether data is saved or submitted only with an order. |
| Problem report | Form collects issue, description, and optional photo. | Endpoint, accepted issue values, validation limits, authorization, upload method/size/type limits, retention, idempotency, and success/error responses. |
| Unauthorized-order report | Form collects confirmation and description; order details are not connected. | Lookup/verification process, endpoint, abuse controls, data minimization, authorization, idempotency, and response/error behavior. |
| Order tracking/support | Screens are prototype-only. | Order identity/access rules, status source and freshness, contact channels, and failure behavior. |

For each confirmed operation, document method/path/version, request and
response schemas, server-side validation, authorization, idempotency where
retries can duplicate an action, and stable error codes/messages. The server
must validate all input regardless of client validation. Do not send database
models directly to the browser.

## Open readiness gates

These gates map to the `Needs Improvement` rows in the backend integration
readiness section of `MIGRATION_AUDIT.md`. They stay open until the named
decision makers provide the inputs; this frontend repository does not contain
those decisions. No endpoint, retention period, upload policy, or authorization
rule should be inferred from the prototype forms.

| Audit finding | Required decision owner | Evidence required to close the finding |
|---|---|---|
| No API or persistence contract is connected. | Product owner and backend owner | An approved contract for each operation that will be integrated, including its lifecycle and success/error behavior. Explicitly record operations that will remain local or out of scope. |
| Reporting submitters are placeholders. | Product owner and backend owner | Approved problem-report and unauthorized-order contracts, including identifiers/lookup flow, accepted values, validation limits, authorization, duplicate-submit handling, and stable errors. If photo upload is supported, specify its transport and limits. |
| Contact, address, report, and photo data need handling decisions before persistence. | Product owner and privacy/security owner | A data inventory for each confirmed flow that names collected fields, purpose, whether each field is sent or stored, access controls, retention/deletion, and upload restrictions. Server-side validation must be part of the corresponding contract. |

Until those artifacts exist, the existing disabled reporting submitters are the
correct frontend behavior. Do not add a guessed API route or enable submission
based only on the visible form fields. Once decisions are approved, update the
contract table above and `INTERACTION_INVENTORY.md` alongside implementation.

## Integration sequence

1. Confirm the operation and data lifecycle in the table above.
2. Define a versioned API contract and representative success/validation/auth/
   conflict/server error responses.
3. Decide privacy, retention, and upload handling before persisting contact,
   address, report, or image data.
4. Implement the backend boundary and server-side validation independently.
5. Add a focused frontend service for the agreed contract, then replace the
   corresponding unavailable submitter or local-only behavior.
6. Record the resulting behavior in `INTERACTION_INVENTORY.md`.

Authentication and roles remain out of scope until a confirmed journey requires
them. MongoDB access, if selected, stays behind the backend and is never
configured in the browser.
