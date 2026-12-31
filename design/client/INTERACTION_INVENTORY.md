# Interaction inventory

This inventory separates behavior present in the static prototypes from behavior implemented in the Next app. Prototype-only controls remain visual references until their route, product behavior, and API needs are confirmed.

## Prototype-to-route map

| Prototype source | Current Next route | Mapping status |
| --- | --- | --- |
| `mobile/shop-page/shop-page.html` + `mobile/item-sheet/item-sheet.html` | `/` | Migrated as one storefront slice with a composed item sheet. |
| `mobile/report-a-problem/report-a-problem.html` | `/report-problem` | Migrated; report service is unconfigured. |
| `mobile/i-didnt-place-this-order/report-order.html` | `/report-order` | Migrated; report service and order details are unconfigured. |
| `mobile/home/home.html` | Unassigned | Product route and relation to the storefront are not confirmed. |
| `mobile/area-picker/area-picker.html` | Unassigned | Product route and entry/exit flow are not confirmed. |
| `mobile/business-page/business-page.html` | Unassigned | Product route is not confirmed. |
| `mobile/cart/cart.html` | Unassigned | Checkout route and shared cart lifetime are not confirmed. |
| `mobile/delivery-details/delivery.html` | Unassigned | Entry point and address persistence are not confirmed. |
| `mobile/delivered/delivered.html` | Unassigned | Order route and preceding status flow are not confirmed. |
| `mobile/rider-at-the-door/rider-at-the-door.html` | Unassigned | Order route and preceding status flow are not confirmed. |
| `mobile/order-status/order-status.html` | Unassigned | Order identifier and status route are not confirmed. |
| `mobile/other-states/other-states.html` | Unassigned | State variants and navigation destination are not confirmed. |
| `mobile/quick-check-unusual-orders/quick-check-unusual-orders.html` | Unassigned | Entry point and decision flow are not confirmed. |
| `mobile/review-and-place/review-and-place.html` | Unassigned | Checkout route and order payload are not confirmed. |
| `mobile/inquiry-form/inquiry-form.html` | Unassigned | Support conversation route and data ownership are not confirmed. |
| `mobile/text-code/text-code.html` | Unassigned | Verification route and retry rules are not confirmed. |

The current route map is intentionally incomplete. The app uses the Next App Router; no alternate router is needed unless the confirmed product flow requires one.

## State ownership

| State | Current owner | Lifetime / boundary |
| --- | --- | --- |
| Item sheet visibility, add-on selection, quantity, note | `StorePage` selection plus `ItemSheetDialog` local state | Component-local; resets when the sheet opens for another item. |
| Cart lines and totals | `StorePage` | In-memory for the current route; refresh loses it and other route prototypes do not share it. |
| Saved-store toggle | `StorePage` | In-memory UI state only. |
| Report form values and submit status | Each reporting form | Route-local; not persisted. |
| Delivery address, order status, support conversation | Not yet migrated | Remain prototype data until ownership and route flow are defined. |

## Migrated React routes

| Route | Controls | Current behavior | Boundary / remaining work |
| --- | --- | --- | --- |
| `/` | Menu row, add button, item sheet, option checkboxes, quantity, note, save store, bottom navigation | Opens a controlled item sheet; option selection and quantity derive the displayed total; add invokes a typed callback and updates in-memory cart totals; save toggles locally. Cart dock is a non-interactive live summary. | Cart state is page-local and resets on refresh. Explore, Orders, Account destinations are not migrated. |
| `/report-problem` | Issue radios, description, image picker, submit | React-controlled values and character count; submit enters pending then shows success/error based on the injected submitter. | Default submitter returns an explicit not-connected error; no report API or upload policy is defined. |
| `/report-order` | Unauthorized-order confirmation, description, submit | React-controlled values and character count; requires confirmation; submit enters pending then shows success/error based on the injected submitter. | Default submitter returns an explicit not-connected error; order lookup and report API are undefined. |

## Prototype screens

| Screen | Visible controls / actions | Status |
| --- | --- | --- |
| Home | Location, notifications, search, category tiles, carousel, restaurant cards, bottom navigation | Prototype-only; routes, search behavior, and catalog data are unconfirmed. |
| Area picker | Back, location search, area selection, continue | Prototype-only; selection and destination route are not connected. |
| Shop page | Back, save, share, search/filter, category tabs, menu rows, cart dock | Prototype-only; the React storefront is the migrated slice. |
| Item sheet | Close, add-ons, quantity, note, add to cart | React equivalent exists on `/`; prototype script remains as reference. |
| Business page | Back, service selection, booking/contact actions | Prototype-only; booking and contact behaviors are not specified. |
| Cart | Quantity, remove, add items, checkout | Prototype-only; cart persistence and checkout are undefined. |
| Delivery details | Address fields, location/map actions, save address | Prototype-only; validation, geocoding, and persistence are undefined. |
| Delivered | Rating, reorder, navigation | Prototype-only; order and rating service are undefined. |
| Rider at the door | Call/message, delivery confirmation actions, bottom navigation | Prototype-only; contact and delivery state actions are undefined. |
| Order status | Timeline, call/message, support actions | Prototype-only; live order status and contact services are undefined. |
| Other states | Bottom navigation and alternate order states | Prototype-only; state transitions and routes are not defined. |
| Quick check unusual orders | Review/continue/decline actions | Prototype-only; decision behavior and backend contract are undefined. |
| Review and place | Edit cart, payment selection, terms, place order | Prototype-only; checkout contract is undefined. |
| Inquiry form | Message entry and send | Prototype-only; conversation state and support service are undefined. |
| Text code | Code entry, resend, continue | Prototype-only; verification service and retry rules are undefined. |
| Report a problem | Issue choice, description, photo picker, send report | React equivalent exists on `/report-problem`; sending is unconnected. |
| I didn’t place this order | Confirmation, description, order details, report action | React equivalent exists on `/report-order`; order details and sending are unconnected. |

## Next decisions

- Confirm the route map and destinations for all navigation controls.
- Define cart persistence and checkout behavior before wiring the cart dock to an order route.
- Define reporting request/response, authorization, idempotency, file upload, retention, and error behavior before replacing the unavailable submitters.
- Specify which call, message, save, search, filter, and support actions are product requirements versus visual-only prototype controls.
