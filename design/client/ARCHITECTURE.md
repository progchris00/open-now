# OpenNow mobile frontend architecture

## Source and application boundary

- `mobile/` contains the original static screen prototypes. Keep it available as the visual reference during migration.
- `assets/` is the prototype asset library. Reuse assets from the app only after checking the reference path and intended role.
- `app/` is the separate Next.js App Router package for the React migration. It owns route composition, shared shell, and app-level styles.
- Keep page-specific composition close to its route. Put components in a shared `components/` area only when they have a demonstrated reuse case.
- Do not add API routes or domain persistence here until the product flows and API contracts are agreed.

## Route and flow map

Routes below are proposed product paths, not a claim that the static prototype currently navigates between them. Dynamic identifiers are placeholders for future data-backed pages.

| Flow | Proposed route | Prototype screen | Notes |
|---|---|---|---|
| Customer | `/` | `mobile/area-picker/area-picker.html` | Entry and service-area selection. |
| Customer | `/home` | `mobile/home/home.html` | Browse categories and nearby places. |
| Commerce | `/shops/[shopId]` | `mobile/shop-page/shop-page.html` | Shared storefront route. |
| Commerce | `/shops/[shopId]` + item dialog | `mobile/item-sheet/item-sheet.html` | Item selection belongs to the storefront; migrate as a dialog state, not a second storefront route. |
| Commerce | `/cart` | `mobile/cart/cart.html` | Cart review and quantity changes. |
| Commerce | `/checkout/review` | `mobile/review-and-place/review-and-place.html` | Review before order placement. |
| Delivery | `/delivery-details` | `mobile/delivery-details/delivery.html` | Address and delivery instructions. |
| Delivery | `/orders/[orderId]` | `mobile/order-status/order-status.html` | Order status and timeline. |
| Delivery | `/orders/[orderId]/delivered` | `mobile/delivered/delivered.html` | Delivered state. |
| Delivery | `/orders/[orderId]/rider-arrived` | `mobile/rider-at-the-door/rider-at-the-door.html` | Rider arrival state. |
| Delivery | `/orders/[orderId]/states` | `mobile/other-states/other-states.html` | Alternate order states; likely becomes status variants under the order route. |
| Support | `/orders/[orderId]/report` | `mobile/report-a-problem/report-a-problem.html` | Report an issue with an order. |
| Support | `/orders/[orderId]/report/unauthorized` | `mobile/i-didnt-place-this-order/report-order.html` | Unauthorized order report. |
| Support | `/support/inquiry` | `mobile/inquiry-form/inquiry-form.html` | General inquiry. |
| Support | `/support/verify` | `mobile/text-code/text-code.html` | Verification code entry. |
| Support | `/orders/[orderId]/unusual-activity` | `mobile/quick-check-unusual-orders/quick-check-unusual-orders.html` | Review unusual order activity. |
| Customer | `/businesses/[businessId]` | `mobile/business-page/business-page.html` | Service-business profile; confirm whether it shares commerce routing. |

The bottom navigation belongs in the customer shell used by home and relevant order states. Checkout, delivery entry, and support pages should use focused layouts when the navigation would distract from the task.

## Shared UI boundaries

- `ScreenHeader`: title, optional back destination, and optional right action. Keep decorative hero headers local.
- `BottomNavigation`: typed route links and active destination, used only on screens that show the existing bottom navigation.
- `RestaurantCard` and `MenuItemCard`: extract when their data shapes are shared by browse and storefront screens.
- `QuantityControl`: controlled value, minimum, change callback, and accessible label; use in cart and item selection.
- Labeled field and error-message primitives: share semantics and presentation while keeping validation in each domain form.
- `StorePage` and `ItemSheet`: one storefront composition with a dialog state for item details; do not carry forward duplicate storefront markup.

Use CSS Modules for feature/component styling and a small global token/reset file. Keep flow-specific content and behavior in route components. Use local React state for dialog/form state; introduce cross-route cart state only when the migrated journey needs it.

## Migration order

1. Establish the app shell and route skeleton.
2. Migrate the storefront and item dialog as the first shared-component slice.
3. Migrate cart and review, then delivery and order status, then support flows.
4. Define API boundaries from confirmed actions before implementing backend integration.
