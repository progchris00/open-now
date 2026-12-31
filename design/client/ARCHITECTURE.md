# OpenNow mobile frontend architecture

## Source and application boundary

- `mobile/` contains the original static screen prototypes. Keep it available as the visual reference during migration.
- `assets/` is the prototype asset library. Reuse assets from the app only after checking the reference path and intended role.
- `app/` is the separate Next.js App Router package for the React migration. It owns route composition, shared shell, and app-level styles.
- Keep page-specific composition close to its route. Put components in a shared `components/` area only when they have a demonstrated reuse case.
- Do not add API routes or domain persistence here until the product flows and API contracts are agreed.

## Confirmed route and flow map

The route map below is the approved first migration target. Dynamic identifiers are placeholders until backend data is available.

| Flow | Proposed route | Prototype screen | Notes |
|---|---|---|---|
| Customer | `/area-picker` | `mobile/area-picker/area-picker.html` | Entry and service-area selection; continue opens `/home`. |
| Customer | `/home` | `mobile/home/home.html` | Browse categories and nearby places. |
| Commerce | `/` (current app route) | `mobile/shop-page/shop-page.html` | Current storefront route. |
| Commerce | Dialog state on `/` | `mobile/item-sheet/item-sheet.html` | Current item selection is composed as a dialog under the storefront, not a second route. |
| Commerce | `/cart` | `mobile/cart/cart.html` | Cart review and quantity changes. |
| Commerce | `/checkout/review` | `mobile/review-and-place/review-and-place.html` | Review before order placement. |
| Delivery | `/delivery-details` | `mobile/delivery-details/delivery.html` | Address and delivery instructions. |
| Delivery | `/orders/[orderId]` | `mobile/order-status/order-status.html` | Order status and timeline. |
| Delivery | `/orders/[orderId]/delivered` | `mobile/delivered/delivered.html` | Delivered state. |
| Delivery | `/orders/[orderId]/rider-arrived` | `mobile/rider-at-the-door/rider-at-the-door.html` | Rider arrival state. |
| Delivery | `/orders/[orderId]/states` | `mobile/other-states/other-states.html` | Separate order update preview under the order route. |
| Support | `/orders/[orderId]/report` and `/report-problem` | `mobile/report-a-problem/report-a-problem.html` | Migrated reporting form; submission remains unconnected. |
| Support | `/orders/[orderId]/report/unauthorized` and `/report-order` | `mobile/i-didnt-place-this-order/report-order.html` | Migrated reporting form; submission remains unconnected. |
| Support | `/support/inquiry` | `mobile/inquiry-form/inquiry-form.html` | General inquiry. |
| Support | `/support/verify` | `mobile/text-code/text-code.html` | Verification code entry. |
| Support | `/orders/[orderId]/unusual-activity` | `mobile/quick-check-unusual-orders/quick-check-unusual-orders.html` | Review unusual order activity. |
| Customer | `/businesses/[businessId]` | `mobile/business-page/business-page.html` | Service-business profile preview; booking remains unconnected. |

The bottom navigation belongs in the customer shell used by home and relevant order states. Checkout, delivery entry, and support pages use focused layouts when the navigation would distract from the task.

## Shared UI boundaries

- `ScreenHeader`: title, optional back destination, and optional right action. Keep decorative hero headers local.
- `BottomNavigation`: typed route links and active destination, used only on screens that show the existing bottom navigation.
- `PreviewPageFrame`: shared header, content frame, and optional navigation for the migrated preview routes. It stays under `features/migration/` because it is scoped to those screens.
- `RestaurantCard` and `MenuItemCard`: extract when their data shapes are shared by browse and storefront screens.
- `QuantityControl`: controlled value, minimum, change callback, and accessible label; use in cart and item selection.
- `FormField`: labeled input or textarea with optional hint/error associations and feature style hooks; reporting, delivery details, and support screens use the same field semantics while keeping validation in each domain form.
- `StorePage` and `ItemSheet`: one storefront composition with a dialog state for item details; do not carry forward duplicate storefront markup.

Use CSS Modules for feature/component styling and a small global token/reset file. Keep flow-specific content and behavior in route components. `CartProvider` owns cart lines, delivery address, and instructions across the confirmed storefront, cart, delivery, and checkout routes for the current app session. State resets on refresh until product requirements define persistence.

### CSS conventions

- Keep the reset and shared design tokens in `app/src/app/globals.css`; define feature-specific rules in colocated `.module.css` files. The `--phone-frame-width` and `--shadow-phone-frame` tokens keep the storefront, cart, and preview shell aligned without changing their per-screen rules.
- Use the shared brand `--color-focus-ring` for visible keyboard focus. Global button and link minimums are `2.75rem`; keep shared navigation hit areas aligned to that size.
- Use camelCase names for CSS Module classes (for example, `.pageIntro` and `.menuItemCard`) and kebab-case names for custom properties (for example, `--color-brand` and `--space-4`).
- The storefront uses `31rem` as its wide-viewport breakpoint for the centered phone frame. Keep short-viewport and narrow-phone exceptions beside the screen styles that need them until another migrated route demonstrates a shared breakpoint.
- Keep the legacy `home.css` and `area-picker.css` responsive overrides as independent prototype references until their mapped app screens have a captured visual baseline. The app preview screens use scoped CSS Modules and do not import either prototype stylesheet.
- `mobile/` stylesheets remain independent prototype references. Move their values into app tokens as each screen migrates and visual parity is reviewed.

## Current migrated route sources

| Next route | Source prototype | App implementation |
|---|---|---|
| `/` | `mobile/shop-page/shop-page.html` and `mobile/item-sheet/item-sheet.html` | `app/src/app/page.tsx`, `app/src/features/storefront/StorePage.tsx`, and `ItemSheetDialog.tsx` |
| `/report-problem` | `mobile/report-a-problem/report-a-problem.html` | `app/src/app/report-problem/page.tsx` and `app/src/features/reporting/ProblemReportForm.tsx` |
| `/report-order` | `mobile/i-didnt-place-this-order/report-order.html` | `app/src/app/report-order/page.tsx` and `app/src/features/reporting/UnauthorizedOrderForm.tsx` |
| `/area-picker`, `/home`, `/businesses/[businessId]` | `mobile/area-picker/area-picker.html`, `mobile/home/home.html`, `mobile/business-page/business-page.html` | Customer routes use `app/src/features/customer/CustomerScreens.tsx` |
| `/cart`, `/delivery-details`, `/checkout/review` | `mobile/cart/cart.html`, `mobile/delivery-details/delivery.html`, `mobile/review-and-place/review-and-place.html` | `CartProvider`, `CartPage`, and `CheckoutReviewPage` in `app/src/features/cart/`; delivery details in `app/src/features/delivery/DeliveryScreens.tsx` |
| `/orders/[orderId]` and child order states | `mobile/order-status/`, `mobile/delivered/`, `mobile/rider-at-the-door/`, `mobile/other-states/`, and `mobile/quick-check-unusual-orders/` | Dynamic pages under `app/src/app/orders/[orderId]/` and `app/src/features/delivery/DeliveryScreens.tsx` |
| `/support/inquiry`, `/support/verify` | `mobile/inquiry-form/inquiry-form.html`, `mobile/text-code/text-code.html` | `app/src/app/support/` and `app/src/features/support/SupportScreens.tsx` |

`app/src/features/migration/PrototypeScreens.tsx` is a small route-kind dispatcher for the preview pages. It delegates customer, delivery/order, and support screens to their feature modules. Keep shared preview framing and CSS scoped to those screens until a second confirmed app feature needs the same patterns.

Shared migrated UI lives in `app/src/components/`; component styles use
`shared-components.module.css`, while feature styles stay next to their feature.
Prototype CSS remains separate and is not imported by the Next app.

## Migration progress and next slices

1. App shell, Next App Router, global tokens, and CSS Modules are established.
2. Storefront and item dialog are migrated at `/` as one composed slice.
3. Reporting flows are migrated at `/report-problem` and `/report-order`.
4. Continue refining the confirmed cart/review, delivery/order, and support
   preview routes; keep each source-to-route mapping in `INTERACTION_INVENTORY.md`.
5. Define API boundaries from confirmed actions before implementing backend
   integration.
