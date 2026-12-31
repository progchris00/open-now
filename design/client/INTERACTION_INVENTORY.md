# Interaction inventory

This inventory separates behavior present in the static prototypes from behavior implemented in the Next app. Prototype-only controls remain visual references until their route, product behavior, and API needs are confirmed.

## Prototype-to-route map

| Prototype source | Current Next route | Mapping status |
| --- | --- | --- |
| `mobile/shop-page/shop-page.html` + `mobile/item-sheet/item-sheet.html` | `/` | Migrated as one storefront slice with a composed item sheet. |
| `mobile/report-a-problem/report-a-problem.html` | `/report-problem` | Migrated; report service is unconfigured. |
| `mobile/i-didnt-place-this-order/report-order.html` | `/report-order` | Migrated; report service and order details are unconfigured. |
| `mobile/home/home.html` | `/home` | Confirmed route; React browse screen added. |
| `mobile/area-picker/area-picker.html` | `/area-picker` | Confirmed entry route; continue action opens `/home`. |
| `mobile/business-page/business-page.html` | `/businesses/[businessId]` | Confirmed dynamic business route; booking remains preview-only. |
| `mobile/cart/cart.html` | `/cart` | Confirmed cart route; reads shared in-memory cart state. |
| `mobile/delivery-details/delivery.html` | `/delivery-details` | Confirmed checkout step; address is shared for the current app session. |
| `mobile/delivered/delivered.html` | `/orders/[orderId]/delivered` | Confirmed order state route. |
| `mobile/rider-at-the-door/rider-at-the-door.html` | `/orders/[orderId]/rider-arrived` | Confirmed order state route; contact actions remain preview-only. |
| `mobile/order-status/order-status.html` | `/orders/[orderId]` | Confirmed dynamic order route. |
| `mobile/other-states/other-states.html` | `/orders/[orderId]/states` | Confirmed order state route. |
| `mobile/quick-check-unusual-orders/quick-check-unusual-orders.html` | `/orders/[orderId]/unusual-activity` | Confirmed order review route. |
| `mobile/review-and-place/review-and-place.html` | `/checkout/review` | Confirmed checkout review route; order placement remains preview-only. |
| `mobile/inquiry-form/inquiry-form.html` | `/support/inquiry` | Confirmed support route; message sending remains preview-only. |
| `mobile/text-code/text-code.html` | `/support/verify` | Confirmed verification route; code delivery/validation remains preview-only. |

The route map above is the confirmed first migration target. The app uses the Next App Router; no alternate router is needed. Routes render preview data until their domain services are defined.

## State ownership

| State | Current owner | Lifetime / boundary |
| --- | --- | --- |
| Item sheet visibility, add-on selection, quantity, note | `StorePage` selection plus `ItemSheetDialog` local state | Component-local; resets when the sheet opens for another item. |
| Cart lines and totals | `CartProvider` in the root layout | Shared across storefront, cart, delivery details, and checkout routes in the current app session; refresh loses it. |
| Delivery address and instructions | `CartProvider` in the root layout | Shared from delivery details to checkout review in the current app session; refresh loses them. |
| Saved-store toggle | `StorePage` | In-memory UI state only. |
| Report form values and submit status | Each reporting form | Route-local; not persisted. |
| Delivery address, order status, support conversation | Not yet migrated | Remain prototype data until ownership and route flow are defined. |

## Migrated React routes

| Route | Controls | Current behavior | Boundary / remaining work |
| --- | --- | --- | --- |
| `/` | Menu row, add button, item sheet, option checkboxes, quantity, note, save store, bottom navigation | Opens a controlled item sheet; add updates shared in-memory cart totals; save toggles locally. Cart dock links to `/cart`. | Cart state is shared across current route transitions and resets on refresh. Explore and account destinations remain unimplemented. |
| `/area-picker` | Area selection, continue | Selects a preview area and opens `/home`. | Area availability is static preview data. |
| `/home` | Search field, category tiles, restaurant cards, bottom navigation | Links to the storefront and service-business preview. | Search and catalog data are not connected. |
| `/businesses/[businessId]` | Service cards, select buttons | Shows service options and preview feedback. | Booking is not connected. |
| `/cart` | Quantity, remove, add items, checkout | Reads and updates shared cart lines; continues to `/checkout/review`. | Cart is in memory and refresh loses it. |
| `/delivery-details` | Address, delivery instructions, save | Saves the address in shared in-memory state and links to checkout review. | Address persistence and map/geocoding are not connected. |
| `/checkout/review` | Items, edit links, delivery details, place order | Shows shared cart and delivery address. | Order placement is not connected. |
| `/orders/[orderId]` and its state routes | Timeline, order updates, rider arrival, unusual activity, delivered | Dynamic order ID appears in route and screen; links connect the preview states. | Live order data and rider contact are not connected. |
| `/support/inquiry`, `/support/verify` | Message, send, verification code, resend | Controlled local preview input and clear unavailable-service feedback. | Support messaging and verification services are not connected. |
| `/report-problem` | Issue radios, description, image picker, submit | React-controlled values and character count; submit enters pending then shows success/error based on the injected submitter. | Default submitter returns an explicit not-connected error; no report API or upload policy is defined. |
| `/report-order` | Unauthorized-order confirmation, description, submit | React-controlled values and character count; requires confirmation; submit enters pending then shows success/error based on the injected submitter. | Default submitter returns an explicit not-connected error; order lookup and report API are undefined. |

## Prototype screens

| Screen | Visible controls / actions | Status |
| --- | --- | --- |
| Home | Location, notifications, search, category tiles, carousel, restaurant cards, bottom navigation | React preview at `/home`; search and catalog data are not connected. |
| Area picker | Back, location search, area selection, continue | React preview at `/area-picker`; continue opens `/home`. |
| Shop page | Back, save, share, search/filter, category tabs, menu rows, cart dock | Prototype-only; the React storefront is the migrated slice. |
| Item sheet | Close, add-ons, quantity, note, add to cart | React equivalent exists on `/`; prototype script remains as reference. |
| Business page | Back, service selection, booking/contact actions | React preview at `/businesses/[businessId]`; booking and contact services are not connected. |
| Cart | Quantity, remove, add items, checkout | React route at `/cart`; shared in-memory cart, no persistence. |
| Delivery details | Address fields, location/map actions, save address | React route at `/delivery-details`; address shared in memory, geocoding is not connected. |
| Delivered | Rating, reorder, navigation | React preview at `/orders/[orderId]/delivered`; reorder links to the storefront. |
| Rider at the door | Call/message, delivery confirmation actions, bottom navigation | React preview at `/orders/[orderId]/rider-arrived`; contact service is not connected. |
| Order status | Timeline, call/message, support actions | React preview at `/orders/[orderId]`; live status and contact service are not connected. |
| Other states | Bottom navigation and alternate order states | React preview at `/orders/[orderId]/states`; route links connect the preview status flow. |
| Quick check unusual orders | Review/continue/decline actions | React preview at `/orders/[orderId]/unusual-activity`; order data is static. |
| Review and place | Edit cart, payment selection, terms, place order | React route at `/checkout/review`; order placement is not connected. |
| Inquiry form | Message entry and send | React preview at `/support/inquiry`; support sending is not connected. |
| Text code | Code entry, resend, continue | React preview at `/support/verify`; verification is not connected. |
| Report a problem | Issue choice, description, photo picker, send report | React equivalent exists on `/report-problem`; sending is unconnected. |
| I didn’t place this order | Confirmation, description, order details, report action | React equivalent exists on `/report-order`; order details and sending are unconnected. |

## Next decisions

- Decide cart persistence before adding refresh-safe or cross-device state.
- Define checkout behavior and API before enabling order placement.
- Define reporting request/response, authorization, idempotency, file upload, retention, and error behavior before replacing the unavailable submitters.
- Specify which call, message, save, search, filter, and support actions are product requirements versus visual-only prototype controls.
