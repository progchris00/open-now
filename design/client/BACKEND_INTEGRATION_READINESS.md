# Backend integration readiness

This document records the frontend boundary and the decisions required before
implementing API endpoints. It follows `MIGRATION_AUDIT.md`: do not infer
authentication, persistence, uploads, or domain behavior from prototype UI.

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
