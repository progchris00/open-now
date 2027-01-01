# OpenNow Client Mobile Design and Layout Audit

**Scope:** Compare the static mobile screens in `client/mobile/` with the 17 client mobile wireframes in `opennow-sample-layout/clients/html/mobile/` and their PNG references in `opennow-sample-layout/clients/images/mobile/`.
**Audit date:** 2027-01-01
**Purpose:** Record design and layout inconsistencies only. No UI, application, or asset files were changed.

## How to read this comparison

The sample layout README identifies the mobile references as **390 × 844 skeletons**. Their gray blocks and labels are placeholders that define content, ordering, and screen composition; they are not the final visual skin. Use them to check hierarchy and required screen content. Use `OPENNOW_DESIGN_SYSTEM.md` for final brand colors, typography, imagery, and component treatment.

The comparison is based on source markup/styles and the supplied sample references. It is not a browser-rendered, device-by-device pixel comparison.

## Summary

The current `client/mobile/` pages contain more polished styling and real imagery than the skeletons, but several screens have drifted in information architecture or omit sample-defined content. The clearest structural gaps are the home page (promotional banner and missing closed-shop section), inquiry form (chat composition instead of the sample's inquiry form), and some delivery/order details that need content-level parity checks. The item sheet and storefront also appear in two overlapping prototype files, which makes the canonical screen composition unclear.

Across the folder, frame sizing and visual tokens vary by screen. Several pages use distinct canvas widths/heights, non-system background colors, and different header treatments. Those differences can make adjacent screens feel like separate products even where their flow is continuous.

## Screen-by-screen findings

| Sample screen | Current source | Status | Design/layout finding |
|---|---|---|---|
| C1a Area picker | `mobile/area-picker/area-picker.html` | Review | Both show a choose-area title, search, area list, and Continue action. The current page adds a large landscape hero and Nearby/All tabs; the sample has a compact “Pilot areas” label and town/province rows. Confirm that the tabs and hero are intentional additions and that the pilot-area grouping remains represented. |
| C1b Home | `mobile/home/home.html` | **Mismatch** | The sample puts area, search, category chips, open-shop rows, a “Closed today” group, and bottom navigation in that order. Current home adds a large branded header and promotional banner before the shop list, uses icon category tiles instead of compact chips, and shows only open shops in the inspected markup. The closed-shop group and explicit closed/order-off treatment are absent. This materially changes the sample’s first-screen hierarchy and browse density. |
| C2a Shop page | `mobile/shop-page/shop-page.html` | **Mismatch** | Both provide a shop cover/summary, categories, product rows, and a persistent cart bar. The sample includes a sold-out product state; no sold-out label or disabled product state appears in the current shop-page markup. Add/confirm that state in the layout so availability is communicated before selection. |
| C2b Item sheet | `mobile/item-sheet/item-sheet.html` | Review | The current file contains a full storefront plus an item sheet, while the sample depicts the sheet as an overlay over the shop page. The same storefront markup also exists in `shop-page.html`; this creates two sources for the base layout and risks visual drift. Ensure the sheet’s options, quantity, optional note, and total-price action remain visible within the overlay composition. |
| C2c Cart | `mobile/cart/cart.html` | Mostly aligned | The sample calls for one shop, item rows with options and quantity controls, fee breakdown, total, and checkout action. Current markup has these regions. The cart uses a distinct 430px device frame and highly illustrated green header; check its content fit and fixed checkout action against the 390px sample viewport. |
| C3a Delivery details | `mobile/delivery-details/delivery.html` | Review | The sample sequence is name, mobile, barangay, street/house, required landmark, optional map pin, optional rider note, then Continue. Current markup includes those fields and map/pin content, but its branded header and map section change the vertical balance. Verify all required fields and the Continue action remain reachable without obscuring form content on short phones. |
| C3b Text code | `mobile/text-code/text-code.html` | Aligned | Current markup includes the first-order-only explanation, six-digit entry, resend timer, and Verify and continue action. The illustration/header is more prominent than the skeleton; confirm the fields and action retain priority at shorter heights. |
| C4a Review and place | `mobile/review-and-place/review-and-place.html` | Aligned | Current markup includes shop/items with edit, delivery details with edit, itemized cash totals, bill options/change, Senior or PWD reminder, cancellation note, and place-order action. The sample’s cash-on-delivery emphasis should remain clear in the final layout. |
| C4b Quick check | `mobile/quick-check-unusual-orders/quick-check-unusual-orders.html` | Aligned | Both contain a confirmation prompt, timer, order summary, and confirm/cancel actions. Keep the time-sensitive action pair together and distinguish this exceptional state from the normal review screen. |
| C5a Order status | `mobile/order-status/order-status.html` | Mostly aligned | Current markup has order summary, six-step status timeline, cash-to-prepare card, shop/rider contacts, and cancel action. The sample says the rider appears only once assigned; current markup includes a rider contact card in the default content. Confirm whether the sample’s conditional state should be represented rather than showing an unassigned rider. |
| C5b Other states | `mobile/other-states/other-states.html` | Review | Current page contains waiting, finding-a-rider, cancellation, rejection, and find-another-shop regions, plus bottom navigation. The sample frames these as distinct state examples with their own message and timing context. Current stacked presentation may combine mutually exclusive states; clarify whether this screen is a state gallery or a single active order state before treating it as a parity match. |
| C6a Rider at the door | `mobile/rider-at-the-door/rider-at-the-door.html` | Mostly aligned | Rider identity/contact, cash amount, bill, discount, change, and pay instructions are present. Current screen uses a compact header and dedicated bill cards; check the amount hierarchy against the sample’s “large and easy to read” requirement and retain the three-item bottom navigation. |
| C6b Delivered | `mobile/delivered/delivered.html` | Mostly aligned | Delivered state, date/time, item/fee/payment/change summary, Order again, Report a problem, and bottom navigation are present. Confirm the receipt details are legible and that the success artwork does not push the two follow-up actions below the usable viewport. |
| C7a Report a problem | `mobile/report-a-problem/report-a-problem.html` | Mostly aligned | Reason choices, details, optional photo, cash-refund notice, and submit action correspond to the sample. The current page adds an introductory illustration/card and uses a large rounded content transition; verify that the reason choices and submission remain the dominant task. |
| C7b I didn’t place this order | `mobile/i-didnt-place-this-order/report-order.html` | Mostly aligned | Current page has order details, an unauthorized-order selection, optional comments, and report action. The sample also foregrounds the explanation that an order was placed with the customer’s number; ensure this context is visible before the form and that order summary details are scannable. |
| C8a Business page | `mobile/business-page/business-page.html` | Aligned | Business photo, identity, category, hours, area, services with price/duration, the no-booking/payment notice, and inquiry CTA are present. The current page uses service cards and a large cover image; preserve those while keeping the sample’s service and inquiry hierarchy clear. |
| C8b Inquiry form | `mobile/inquiry-form/inquiry-form.html` | **Mismatch** | The sample is a form with name, mobile number, service selection, request details, preferred day/time, and Send inquiry. Current page is a chat thread with quick inquiry chips and a message composer. This is a different interaction and layout; the sample-required structured fields are not present in the inspected markup. |

## Cross-screen inconsistencies

### Frame and viewport behavior

- The sample phone is consistently 390 × 844. Current prototype frames vary: several use a 430px maximum width, home/area picker use 500px, and some screens constrain height while others rely on full viewport/minimum height. Examples include `cart.css`, `review-and-place.css`, `home.css`, and `area-picker.css`.
- The sample layouts reserve a clear bottom navigation or bottom action area where specified. Current pages use different footer strategies (fixed, flowing, or inside a scroll container). On short screens this may change what remains visible, especially for checkout, forms, and delivery states.
- Verify each route at 390px wide and at shorter viewport heights, then at narrow phones. Avoid page-specific outer frame widths that produce inconsistent gutters and device scale.

### Brand styling and typography

- The design system specifies Inter and the core palette `#F45B35`, `#173D32`, `#FAF8F4`, `#242624`, `#E8BD43`, and `#E9685D`. Current prototype CSS uses several alternate page backgrounds (including `#fff9f1`, `#fff9f5`, and `#faf6ef`), multiple greens, and one Arial-first delivery-details page. Those local values should be reconciled with the design-system tokens when visual parity is refined.
- Header shapes, corner radii, page gutters, and elevation/decorative treatments vary substantially between screens. The sample wireframes intentionally do not establish final decoration; use consistent system tokens and reserve distinct hero treatments for screens that need them.
- Sample labels use concise screen titles and compact rows/chips. Current pages often use larger hero titles, illustrations, promotional sections, or large card surfaces. Keep those only where they support the required task hierarchy and do not displace sample-defined information.

### Flow and state presentation

- The sample defines conditional states in several places: first-order-only code verification, rider shown after assignment, unusual-order confirmation only when triggered, shop/rider status variants, and no booking/payment for service inquiries. Current page layouts should preserve these conditions instead of presenting mutually exclusive content together or leaving the condition unstated.
- Make fee labels and amounts consistent across cart, review, status, rider-at-door, and delivered screens. The sample explicitly identifies the ₱5 service fee and cash/change details.

## Recommended parity order

1. Resolve the C1b home hierarchy and closed-shop section.
2. Decide whether C8b is the sample-defined inquiry form or a separately approved chat experience; restore the sample fields if the target is wireframe parity.
3. Define the item-sheet ownership/overlay relationship between C2a and C2b, then verify that shared storefront styling stays consistent.
4. Confirm conditional content for C5a/C5b and the first-order-only C3b flow.
5. Normalize frame width, bottom-action behavior, typography, and color tokens across the rest of the flow.

## Files reviewed

- `client/mobile/` HTML and CSS screen pairs.
- `opennow-sample-layout/clients/README.md` and the 17 mobile HTML/PNG references.
- `OPENNOW_DESIGN_SYSTEM.md` for final branded visual rules.
