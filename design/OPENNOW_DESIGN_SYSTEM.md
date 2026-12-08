# OpenNow — UI/UX Brand & Design System Guide

> **Purpose:** This document translates the OpenNow moodboard into practical, implementation-ready design direction for a coding agent. Use it as the visual source of truth when building or refining OpenNow web and mobile interfaces.
>
> **Brand character:** Friendly, local, energetic, dependable, and distinctly Filipino. OpenNow should feel like a trusted neighborhood service that makes discovering and ordering from local businesses simple.

---

## 1. Brand direction

### Brand idea

OpenNow connects people with nearby local businesses and services. The moodboard communicates a community-first, everyday-commerce experience through:

- **Local familiarity:** neighborhood eateries, sari-sari stores, familiar Filipino food, and real human interactions.
- **Reliable convenience:** delivery riders, clear roads, location cues, and a recognizable delivery identity.
- **Warmth and optimism:** cream surfaces, sunny yellow, orange, and coral.
- **Trust and stability:** deep forest green, restrained layouts, and clear interface hierarchy.

The product should feel approachable rather than corporate, playful rather than childish, and modern without losing its local character.

### Brand personality

| Attribute | Design expression |
|---|---|
| Friendly | Warm language, rounded shapes, approachable imagery |
| Local | Filipino neighborhood businesses, food, storefronts, and people |
| Dependable | Clear status, predictable flows, readable information |
| Energetic | Orange/coral accents and confident calls to action |
| Practical | Strong hierarchy, simple navigation, minimal friction |

### Experience principles

1. **Make the next action obvious.** Users should quickly understand how to discover a store, choose items, and complete an order.
2. **Keep local businesses at the center.** Use real-feeling merchant photography and give stores, products, and people room to be recognizable.
3. **Build trust through clarity.** Show prices, delivery fees, availability, order status, and important conditions before users commit.
4. **Use color with purpose.** Green anchors the experience; orange/coral draws attention to primary actions and important moments.
5. **Design for everyday use.** Favor readable text, comfortable touch targets, clear feedback, and resilient empty/error/loading states.

---

## 2. Color system

The following six colors are taken from the moodboard. Preserve these hex values as the core brand palette.

| Token | Hex | Intended role |
|---|---|---|
| `brand-orange` | `#F45B35` | Primary action accent, prominent highlights, selected emphasis |
| `brand-green` | `#173D32` | Primary brand color, navigation, headers, strong surfaces |
| `surface-cream` | `#FAF8F4` | Main app background, warm neutral surfaces |
| `text-charcoal` | `#242624` | Primary text, high-contrast icons, dark neutral elements |
| `brand-yellow` | `#E8BD43` | Secondary accent, promotional highlights, badges used sparingly |
| `brand-coral` | `#E9685D` | Supporting accent, secondary emphasis, friendly status moments |

### Suggested semantic tokens

These semantic assignments are implementation guidance derived from the palette. Keep the original six brand values unchanged.

```css
:root {
  /* Brand */
  --color-brand-orange: #F45B35;
  --color-brand-green: #173D32;
  --color-brand-yellow: #E8BD43;
  --color-brand-coral: #E9685D;

  /* Neutrals */
  --color-surface-cream: #FAF8F4;
  --color-text-charcoal: #242624;
  --color-white: #FFFFFF;

  /* Semantic assignments */
  --color-background: var(--color-surface-cream);
  --color-surface: var(--color-white);
  --color-primary: var(--color-brand-green);
  --color-primary-action: var(--color-brand-orange);
  --color-text-primary: var(--color-text-charcoal);
  --color-text-inverse: var(--color-surface-cream);
  --color-border: #E7E2D9;
  --color-muted-surface: #F1EEE7;
  --color-focus: var(--color-brand-green);
}
```

### Color usage rules

- Use **cream** as the default page background. It gives the interface warmth and avoids the sterile feel of an all-white product.
- Use **deep green** for brand anchors: top bars, selected navigation states, prominent headings, and occasional full-width sections.
- Use **orange** for the primary action in a screen or component, such as “Add to cart”, “Continue”, or “Place order”. Do not make every element orange.
- Use **yellow** for limited promotional emphasis, small highlights, or supporting illustrations. Avoid using it for long blocks of small text.
- Use **coral** as a secondary accent. It should complement orange rather than compete with it.
- Use **charcoal** for normal body text and important icons.
- Use white surfaces for cards, sheets, and grouped content placed on cream backgrounds.

### Contrast and accessibility

- Do not assume that every brand color is suitable for text on every background. Check actual text/background contrast.
- Prefer charcoal or deep green text on cream, white, and yellow surfaces.
- Use cream or white text on deep green surfaces.
- For orange and coral buttons, validate contrast. If white text does not meet the required contrast for the chosen size and weight, use charcoal text or a darker accessible treatment.
- Never communicate order state, errors, or selection using color alone. Pair color with text, icons, or shape.
- Provide a visible keyboard focus indicator and ensure interactive controls remain distinguishable.

---

## 3. Typography

### Primary typeface: Inter

The moodboard specifies **Inter Bold** and **Inter Medium**. Use Inter throughout the product UI.

| Role | Typeface | Weight | Guidance |
|---|---|---:|---|
| Display / hero heading | Inter | 700–800 | Large, confident, short headings |
| Page heading | Inter | 700 | Clear screen-level hierarchy |
| Section heading | Inter | 700 | Compact, easy to scan |
| Card / item title | Inter | 600–700 | Distinguish names from supporting details |
| Body | Inter | 400–500 | Comfortable reading size and line height |
| Labels / metadata | Inter | 500 | Short labels, prices, timestamps, helper text |
| Button | Inter | 600–700 | Strong, concise action labels |

The moodboard also shows a decorative OpenNow wordmark/display treatment. Treat this as **brand artwork only**. Do not use a decorative display font for navigation, prices, body copy, forms, or functional UI. Use the supplied logo asset where available; do not recreate the wordmark by typing a guessed font.

### Type scale

Use this as a starting scale and adapt responsively:

```css
:root {
  --font-family-sans: "Inter", system-ui, -apple-system, BlinkMacSystemFont,
    "Segoe UI", sans-serif;

  --font-size-xs: 0.75rem;    /* 12px */
  --font-size-sm: 0.875rem;   /* 14px */
  --font-size-base: 1rem;     /* 16px */
  --font-size-lg: 1.125rem;   /* 18px */
  --font-size-xl: 1.25rem;    /* 20px */
  --font-size-2xl: 1.5rem;    /* 24px */
  --font-size-3xl: 1.875rem;  /* 30px */
  --font-size-4xl: 2.25rem;   /* 36px */
}
```

### Typography rules

- Use sentence case for most interface labels and headings.
- Keep headings concise and descriptive.
- Use tabular numerals for prices, totals, and order identifiers when supported.
- Avoid overly tight line-height. Body text should generally use `1.45–1.6`.
- Do not use all caps for normal content. Reserve it for short labels or category markers, with restrained letter spacing.
- Avoid using multiple typefaces in the interface.

---

## 4. Logo and brand mark

The moodboard contains a white OpenNow wordmark and a distinctive symbol that combines a location/person-like form with motion lines.

### Logo usage

- Use the official logo asset supplied by the project. Prefer SVG for web interfaces and transparent PNG where SVG is unavailable.
- Preserve the logo's proportions, internal spacing, and original colors.
- Do not stretch, rotate, crop, redraw, or add effects to the logo.
- Use the white logo on deep green or other sufficiently dark brand surfaces.
- Use a dark-green logo on cream or white surfaces if an approved dark variant exists.
- Maintain clear space around the mark. As a practical minimum, leave space equivalent to the height of the symbol's central circular detail on all sides.
- Do not place the full wordmark in every small navigation area. Use an approved symbol-only asset where space is limited.
- Do not approximate the symbol with an unrelated location-pin or delivery icon.

### Asset handling

If the repository already contains logo files, inspect and reuse the correct variants before creating new assets. Do not invent a new logo, substitute emoji, or generate a text-based approximation.

---

## 5. Imagery and photography

The moodboard's photography is a major part of the brand identity. It shows Filipino food, small neighborhood shops, delivery riders, local streets, and customer-to-rider handoffs.

### Image direction

Use imagery that feels:

- Authentic, warm, candid, and human.
- Rooted in Filipino neighborhoods and local commerce.
- Naturally lit, with warm daylight or warm shop lighting.
- Focused on real products, storefronts, food, merchants, riders, and customers.
- Color-rich but not heavily filtered or artificially saturated.

### Preferred subjects

1. Filipino meals presented appetizingly and clearly.
2. Small local eateries, food stalls, and sari-sari stores.
3. Delivery riders in a recognizable delivery context.
4. Friendly merchant/customer handoffs.
5. Neighborhood streets and storefront exteriors.
6. Local service providers and their places of business as the product expands.

### Image treatment

- Use large, clear merchant and food photos where they help users make a decision.
- Prefer consistent aspect ratios within the same component type.
- Use `object-fit: cover` for photographic cards and thumbnails.
- Keep the subject visible when cropping. Avoid cropping food, faces, storefront signs, or important product details.
- Use subtle corner rounding for image cards. Avoid excessive rounding that makes the interface feel toy-like.
- Use a neutral cream or muted placeholder while images load.
- Provide a deliberate fallback for broken or unavailable images.
- Do not use generic foreign stock photography when local context is important.
- Do not use images as a substitute for essential product information.

---

## 6. Graphic language and supporting motifs

The moodboard includes a road illustration with dashed lane markings and a geometric pattern using green, cream, yellow, orange, and coral.

### How to use the motifs

- Use the road motif sparingly in onboarding, delivery-related empty states, promotional artwork, or decorative section backgrounds.
- Use the geometric pattern as a supporting brand texture, not as a default background behind dense interface content.
- Keep decorative motifs away from important text, form fields, prices, and controls.
- Use the brand colors in a balanced way. The pattern should support the content rather than compete with it.
- Prefer simple, flat illustrations with clear silhouettes and limited colors.

### Avoid

- Random gradients that are not present in the moodboard.
- Heavy shadows, glassmorphism, neon effects, or glossy 3D styling.
- Dense decorative patterns behind operational screens.
- Excessive use of motion lines or road graphics.
- Unrelated illustration styles mixed within the same product.

---

## 7. Iconography

The moodboard's supporting marks include the primary brand symbol, a location pin, and a circular delivery/service badge.

### Icon rules

- Use one consistent icon family throughout the application.
- Prefer simple, clean, rounded or moderately softened line icons that complement the friendly brand.
- Use filled icons selectively for active navigation or high-priority actions.
- Keep icon stroke weight and visual size consistent within a component.
- Pair unfamiliar icons with text labels.
- Use the official OpenNow symbol only for brand identification, not as a generic icon for every action.
- Do not use emoji as replacements for interface icons.

### Core icon concepts

The product will commonly need icons for home, search, location, store, food/category, cart, orders, profile, notifications, delivery, time, payment, help, and status. Select icons that are immediately recognizable and maintain consistent visual treatment.

---

## 8. Shape, spacing, borders, and elevation

The moodboard suggests a clean, friendly system with strong color blocks and simple geometric forms. It does not define exact component radii or spacing measurements, so use the following as implementation defaults rather than fixed brand facts.

### Shape

- Use moderately rounded cards and controls.
- Suggested card radius: `12–16px`.
- Suggested button/input radius: `10–12px`.
- Use pill shapes only for compact chips, filters, and status labels where appropriate.
- Avoid making every container fully pill-shaped.

### Spacing

Use a consistent spacing scale based on 4px:

```css
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;
  --space-16: 64px;
}
```

- Use 16–24px as a common mobile screen gutter.
- Group related information closely and separate unrelated groups more clearly.
- Maintain consistent spacing between repeated cards and list items.
- Do not compress forms or checkout screens to fit more content above the fold.

### Borders and elevation

- Prefer subtle neutral borders to separate surfaces.
- Use shadows sparingly and only when they communicate layering, such as a bottom sheet or floating cart summary.
- Avoid heavy drop shadows around every card.
- Use surface contrast and spacing before adding elevation.

---

## 9. Component styling guidance

### Buttons

**Primary button**
- Use brand orange for the main action in most light-surface flows.
- Use a strong, readable label in Inter Semibold/Bold.
- Make the full button easy to tap.
- Provide default, pressed, disabled, and loading states.
- Keep one visually dominant primary action per decision area.

**Secondary button**
- Use a white or cream surface with a green or charcoal label and a subtle border.
- Use for alternative actions that should remain visible but less prominent.

**Tertiary / text button**
- Use green or charcoal text without a filled background.
- Reserve for low-emphasis actions such as “See all” or “Edit”.

### Cards

- Use white cards against the cream page background.
- Use a subtle border or very light elevation to define the card edge.
- Give the title, key detail, and action clear hierarchy.
- Keep card layouts consistent across repeated content.
- Avoid placing too much metadata in a single card.

### Inputs and forms

- Use white input surfaces with clear borders.
- Labels must remain visible; do not rely only on placeholder text.
- Show focus, error, disabled, and filled states.
- Place validation feedback close to the relevant field.
- Use concise, helpful error messages that explain how to recover.
- Preserve user-entered values when validation fails.

### Chips and filters

- Use compact rounded shapes.
- Use green for selected states where it fits the context.
- Use a light neutral surface and charcoal text for unselected states.
- Do not rely on color alone to show selection; use a clear border, check, or other state cue.

### Navigation

- Keep navigation predictable and consistent.
- Use the brand green for selected navigation emphasis.
- Keep labels short and pair icons with labels when the icon's meaning may be unclear.
- Respect platform conventions on mobile and web rather than forcing one navigation pattern everywhere.

### Status indicators

- Use compact labels with clear text, such as “Preparing”, “On the way”, or “Delivered”.
- Use color as a supporting cue, not the only status signal.
- Keep status colors consistent throughout customer, merchant, rider, and admin experiences.
- Do not assign a meaning to orange, coral, or yellow that conflicts with the rest of the product.

---

## 10. Layout and responsive behavior

The moodboard defines the visual identity, not exact screen layouts. Choose layout patterns based on the task and platform.

### Mobile

- Design mobile-first for customer ordering and delivery tasks.
- Use comfortable touch targets (aim for at least 44 × 44 CSS pixels where practical).
- Keep key actions reachable and avoid placing essential controls too close to screen edges.
- Use bottom sheets for focused selections when they reduce navigation overhead.
- Keep checkout totals and the primary continuation action easy to find.
- Respect safe areas and the on-screen keyboard.

### Desktop and tablet

- Use a centered content container with a sensible maximum width.
- Use wider layouts for browsing, merchant management, and admin workflows when additional columns improve scanning.
- Do not simply stretch mobile cards across a desktop viewport.
- Maintain the same colors, type, radii, and component behavior across breakpoints.

### General layout rules

- Establish a clear page hierarchy: page title, supporting context, primary content, then secondary information.
- Use a consistent grid and alignment system.
- Avoid unnecessary horizontal scrolling.
- Keep important information visible without forcing users to inspect decorative elements.
- For dense operational dashboards, prioritize information density and scanability while preserving the brand palette.

---

## 11. Motion and interaction feedback

Motion should make the product feel responsive and understandable, not decorative.

- Use short transitions for hover, pressed, selected, and expanded states.
- Provide immediate feedback after actions such as adding an item to cart or applying a filter.
- Use progress indicators for operations that take noticeable time.
- Avoid long or elaborate animations during checkout and order tracking.
- Respect `prefers-reduced-motion`.
- Ensure all important interactions work with keyboard input on web.

---

## 12. Content and microcopy

The visual identity is friendly and local. Interface language should match it.

- Use plain, direct, conversational language.
- Keep action labels specific: “Add to cart”, “Place order”, “Track order”, “Contact store”.
- Avoid vague actions such as “Proceed” when a more specific label is possible.
- Use familiar terms for local businesses, food, delivery, and payment.
- Be respectful and helpful when an order is delayed, cancelled, or unavailable.
- Do not use jokes or overly playful language in payment errors, safety issues, or other stressful moments.
- Use consistent capitalization and terminology across customer, merchant, rider, and admin interfaces.

---

## 13. Required interface states

Every interactive feature should be designed and implemented beyond its ideal success state.

For each data-driven screen or component, consider:

- **Loading:** show a restrained skeleton or progress indicator that reflects the final layout.
- **Empty:** explain what is missing and provide a useful next action.
- **Error:** explain what happened in plain language and offer retry or recovery when possible.
- **Offline:** communicate that connectivity is unavailable and distinguish cached information from live information.
- **Disabled:** show why an action is unavailable when the reason is not obvious.
- **Success:** confirm the completed action and make the next step clear.
- **Unavailable:** clearly identify closed stores, unavailable products, or unsupported delivery locations.
- **Permission denied:** explain why a permission is useful and provide a manual alternative where possible.

Do not invent operational rules or order statuses. Follow the product requirements and API contract for actual business logic.

---

## 14. Accessibility and usability checklist

- [ ] Text and controls have sufficient contrast.
- [ ] All interactive elements have visible focus states.
- [ ] Controls have accessible names and appropriate semantic elements.
- [ ] Touch targets are comfortably sized.
- [ ] Forms use persistent labels and clear validation.
- [ ] Errors are not communicated by color alone.
- [ ] Images have meaningful alt text when they convey information.
- [ ] Decorative images and motifs are hidden from assistive technology.
- [ ] Keyboard navigation works on web.
- [ ] Reduced-motion preferences are respected.
- [ ] Text remains usable when zoomed or enlarged.
- [ ] Important actions are not distinguished by color alone.

---

## 15. Implementation guidance for the coding agent

### Source-of-truth order

When implementing a screen, use this priority order:

1. The feature requirements, user stories, and acceptance criteria define **what the screen must do**.
2. Existing repository architecture, shared components, and API contracts define **how it must work**.
3. This document defines **how the interface should look and feel**.
4. Existing approved OpenNow screens and assets provide additional consistency references.

Do not change business logic, API behavior, permissions, or required workflows merely to match a visual preference.

### Before coding

1. Inspect the existing project structure and identify the relevant app, route, page, and component.
2. Inspect existing design tokens, global styles, fonts, and shared UI components.
3. Locate and reuse the official OpenNow logo and existing brand assets.
4. Review neighboring screens to understand established navigation and interaction patterns.
5. Identify the required loading, empty, error, disabled, and success states.

### While coding

- Centralize the palette, typography, spacing, radii, and other reusable tokens.
- Reuse shared components rather than creating near-duplicates for each page.
- Keep components composable and use semantic HTML on web.
- Use the existing framework and conventions in the repository; do not introduce a new UI library without a clear need.
- Use real project assets where available. Do not use emoji or arbitrary remote images as final substitutes.
- Ensure responsive behavior at mobile, tablet, and desktop widths relevant to the project.
- Keep visual styling separate from business logic where the architecture allows.
- Preserve existing functionality and data handling.

### Before marking work complete

- Compare the implementation against the moodboard and this guide.
- Check the page at narrow and wide viewport sizes.
- Verify primary, secondary, disabled, loading, and error states.
- Check spacing, typography, image cropping, and alignment.
- Verify keyboard interaction and visible focus on web.
- Confirm that no required feature or workflow was removed.
- Remove temporary placeholder styling and debug UI.

### Do not

- Do not use a different palette because it looks trendy.
- Do not make the entire interface orange, yellow, or dark green.
- Do not introduce gradients, glassmorphism, neon colors, or heavy shadows without an approved design reference.
- Do not use decorative display typography for functional text.
- Do not recreate or distort the official logo.
- Do not use generic stock imagery when a local Filipino context is needed.
- Do not invent business rules, data, or order states.
- Do not sacrifice readability or accessibility for visual similarity.

---

## 16. Quick visual acceptance criteria

A screen is visually aligned with OpenNow when:

1. The overall surface feels warm and approachable, with cream as the primary light background.
2. Deep green provides a recognizable brand anchor.
3. Orange is used deliberately for the most important actions.
4. Yellow and coral appear as supporting accents rather than competing primary colors.
5. Inter is used consistently for all functional interface typography.
6. Cards, controls, and spacing feel clean, structured, and comfortably touchable.
7. Photography feels authentic to Filipino local commerce and delivery.
8. Icons share one coherent visual style.
9. The interface is easy to scan and the next action is obvious.
10. Responsive, accessible, and non-happy-path states are implemented—not just the ideal screen.

---

## 17. Compact design token reference

| Category | Token / value |
|---|---|
| Primary brand | `#173D32` |
| Primary action | `#F45B35` |
| Main background | `#FAF8F4` |
| Main text | `#242624` |
| Supporting accent | `#E8BD43` |
| Supporting accent | `#E9685D` |
| Typeface | Inter |
| Main weights | 500 Medium, 700 Bold |
| Spacing base | 4px |
| Common mobile gutter | 16–24px |
| Suggested card radius | 12–16px |
| Suggested control radius | 10–12px |
| Image style | Authentic, warm, local, human |
| Graphic motifs | Road lines and geometric color pattern, used sparingly |
| Overall feel | Friendly, dependable, energetic, Filipino local-commerce |

**Final instruction:** Treat this guide as the shared visual language for OpenNow. Apply it consistently across screens, while allowing each feature's information architecture and interaction design to serve its users and tasks.
