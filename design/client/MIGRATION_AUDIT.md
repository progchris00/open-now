# OpenNow Mobile UI — MERN Migration Audit

**Scope:** current directory `/home/ftlvnx/repos/open-now/design/client` only  
**Audit date:** 2026-12-26  
**Purpose:** assess the existing static frontend and recommend an incremental React/MERN target. No application code was rewritten.

## Evidence and scope limits

The inspected directory contains 147 files: 17 HTML pages, 17 CSS files, one standalone JavaScript file, and 112 files under `assets/` (83 SVG, 19 PNG, 6 JPEG, and 4 JPG). The visible source is under `mobile/` and `assets/`. There is no `package.json`, React app, Express server, MongoDB model, test setup, or API implementation in this directory. This is a design/prototype frontend, not a MERN application yet.

The parent repository has pre-existing modified files (`../../.gitignore`, `../../compose.prod.yaml`, `../../compose.yaml`). They are outside this audit's requested directory and were not changed. No assumptions are made about their purpose or the intended production backend. This report is based on static inspection, not browser/device testing, formal HTML validation, accessibility automation, or asset visual review. “Unused asset” is therefore not asserted unless a reliable reference check establishes it.

## A. Executive summary

This is a sizeable mobile-first UI prototype with coherent screen-level grouping, mostly paired HTML/CSS files, semantic landmarks on many pages, descriptive asset folders, and responsive rules. It already demonstrates useful product flows: home and shop browsing, cart/review, delivery details, delivery/order status, and support/reporting screens. These patterns can be preserved during migration.

The main architectural limitation is that each screen is currently an independent document with its own stylesheet. Shared navigation, headers, buttons, design tokens, and form patterns are repeated rather than represented once. Most controls are static. Behavior is concentrated in `mobile/item-sheet/app.js` and inline scripts in two reporting screens, with DOM querying and direct mutation. This is a good source for incremental UI migration, but not yet an application architecture or backend-ready frontend.

**Overall migration readiness: Moderate for visual/UI migration; low for functional/backend migration.** The project has clear screen boundaries and a useful asset library, but needs a shared shell/design foundation, JSX conversion, functional requirements mapping, and a deliberate data/API contract before MERN integration. Start by consolidating and documenting; do not attempt to convert every screen in one pass.

## B. Comprehensive audit checklist

Priority means impact if left unresolved during migration. Statuses describe only inspected evidence.

### Project structure and architecture

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Needs Improvement | `mobile/` has 17 screen folders; most use a page-named HTML/CSS pair, while `shop-page` and `item-sheet` use generic `index.html`/`styles.css`. | Normalize page naming and map each prototype to a product route before React setup. | Medium |
| Needs Improvement | No frontend package manifest, app entry point, router, shared styles, or build configuration exists in this directory. | Create a frontend app as a separate workspace/package when migration starts; keep the prototype source available as reference until parity. | High |
| Needs Improvement | Screen-level separation is clear, but common application concerns are duplicated across pages. | Introduce shared layouts and primitives based on demonstrated repetition; keep unique flow content page-specific. | High |
| Needs Improvement | `mobile/other-states/other-states.html` contains an outer `<main>` and nested `<main class="app-content">`. | Use one main landmark and represent the inner content as a section/div during JSX conversion. | Medium |
| Needs Improvement | Page titles and classes are screen-specific; there is no route or flow map. | Document screen transitions and classify pages as customer, commerce, delivery, or support flows. | High |
| Not Applicable | Duplicate binary assets were checked by file hash; none were detected. | Recheck after asset consolidation; visual near-duplicates still need manual review. | Low |

### HTML quality

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Passed | All 17 inspected HTML files include a title, language declaration, viewport metadata, and at least one H1. | Preserve these document fundamentals in the React document shell and route metadata. | Low |
| Passed | Both storefront prototypes use the local arrow SVG for the back control, with decorative image markup hidden from assistive technology. | Keep the icon path centralized when this pattern moves into a shared header component. | Low |
| Needs Improvement | Several decorative icon images have generic non-empty alt text (for example “Field Icon”, “Map Image”, “Back Icon”); other decorative images already use `aria-hidden`. | Use empty alt for decorative images and meaningful accessible names on interactive controls. | Medium |
| Needs Improvement | Some back controls are non-interactive `div`s, e.g. `mobile/delivery-details/delivery.html` header back control. | Convert navigation actions to links or buttons with keyboard operation and an accessible name. | High |
| Needs Improvement | Many screens have buttons without explicit `type`; in a real form this can accidentally submit. Several static buttons do not have behavior yet. | Give buttons explicit types and define expected action/state for each control. | Medium |
| Needs Improvement | Form labels are not consistently explicit. `delivery-details` uses placeholders for field names; placeholder text disappears and is not a durable label. | Add associated `<label>` elements, validation messages, and error associations. | High |
| Needs Improvement | `report-a-problem` has a real form with submit handling; `i-didnt-place-this-order` uses a button and inline listeners without a form. | Standardize submit semantics and validation; preserve current prototype behavior where intended. | Medium |

### CSS organization

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Needs Improvement | Each page imports its own stylesheet; common body, header, button, navigation, and responsive patterns recur. | Extract a small global reset/token layer and shared component styles; use CSS Modules for page/component scoping. | High |
| Needs Improvement | Repeated `body` declarations are present in multiple files (e.g. `cart.css`, `delivery.css`, `order-status.css`); `home.css` and `area-picker.css` contain later responsive blocks that re-target earlier rules. | Consolidate each file’s rules in logical order, then migrate stable shared values into tokens. | Medium |
| Needs Improvement | `item-sheet/styles.css` contains repeated media-query sections and overlaps the storefront styling from `shop-page/styles.css`. | Separate storefront styles from modal styles and avoid carrying duplicate rules into React. | Medium |
| Needs Improvement | Colors, spacing, dimensions, and font values are predominantly literal values; several screens define their own `:root`. | Establish tokens for observed recurring colors, spacing, radii, typography, and breakpoints after a visual comparison. | Medium |
| Needs Improvement | Responsive behavior exists, mostly via screen-specific max-width/max-height queries; shared breakpoint intent is not centralized. | Keep page-specific responsive exceptions but define shared breakpoints and test phone widths and short viewports. | Medium |
| Passed | `prefers-reduced-motion` handling exists in several complex screens including `order-status.css`, `other-states.css`, and the shop styles. | Retain and make motion preferences consistent across migrated interactive components. | Low |
| Needs Improvement | No clear evidence of a project-wide naming convention; classes range from generic names (`.header`, `.content`) to BEM-like names (`.item-sheet__add-button`). | Adopt one documented CSS Modules convention; avoid a broad rename until screens are migrated. | Low |

### Reusable components

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Needs Improvement | Bottom navigation appears in `home`, `delivered`, `other-states`, and `rider-at-the-door`, with similar icon/label items. | Build `BottomNavigation` with `items`, `activeItem`, and navigation callbacks/links. | High |
| Needs Improvement | Back/header controls recur throughout flows, with variant-specific title/actions. | Build a restrained `ScreenHeader` (`title`, `backTo`, optional `rightAction`) and keep unique decorative headers local. | Medium |
| Needs Improvement | Restaurant and menu card patterns repeat within home and shop screens. | Create `RestaurantCard` and `MenuItemCard` where data shape is shared; pass content/actions as props. | High |
| Needs Improvement | Quantity controls appear in cart and item sheet. | Extract `QuantityControl` (`value`, `min`, `onChange`, `label`) and use it in both contexts. | Medium |
| Needs Improvement | Form field patterns repeat in delivery and issue/report screens, but their semantics differ. | Share low-level labeled field/error primitives; keep complete forms and domain validation page-specific. | Medium |
| Needs Improvement | The shop and item-sheet screens share almost all storefront structure; their HTML is not byte-identical, and the item sheet adds roughly 470 lines of modal CSS to the shared style base. | Make one `StorePage` and compose an `ItemSheet` modal; do not maintain two storefront copies. | Critical |
| Passed | Some sections are unique and should remain page-specific (order timeline/status, map illustration, support conversation, order review). | Avoid splitting every section into a component; extract only when reused or when it isolates meaningful behavior. | Low |

### Asset management

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Passed | Assets are grouped by broad roles under `assets/icons`, `assets/graphics-illustrations`, `assets/logo`, and `assets/restaurant-logos`. | Preserve this domain grouping while converting references to imports or a centralized public URL strategy. | Low |
| Passed | Asset file names now use lowercase kebab-case, with a recorded rename map for the previously inconsistent names. | Keep new names descriptive and update the manifest/checker when files move. | Low |
| Passed | Menu photography now lives under `assets/catalog/menu-items`; shared interface icons remain under `assets/icons`, and the Next storefront serves its migrated subset from `app/public/assets`. | Preserve this split: prototype source assets remain available while migrated routes expose only the assets they use. | Low |
| Passed | The local reference checker resolves every HTML, CSS, JavaScript, and app-source asset reference. Both storefront back icons already point to valid assets. | Run `node scripts/check-asset-references.mjs` after asset changes. | Low |
| Not Applicable | No video or font files were found in the visible asset inventory; pages link Google Fonts externally. | If font licensing/performance requires, self-host approved font files; otherwise retain a controlled external font reference. | Low |
| Needs Improvement | The manifest records inventory and dimensions for the migrated storefront images, which use Next Image sizing; the remaining prototype raster assets have not had display-size or optimization review. | Record intended display sizes as routes migrate, then optimize raster assets that are oversized for their rendered use. | Medium |

### JavaScript functionality

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Passed | The migrated item sheet uses React state for dialog visibility, add-on selection, quantity, and note; unit and line totals derive from the selected options and quantity. | Retain one React state owner and preserve the native dialog’s keyboard close behavior. | Low |
| Passed | The React item sheet calls a typed `onAddToCart` callback; the current storefront owns an in-memory cart state. | Connect that callback to a cart service only after persistence and API requirements are defined. | Medium |
| Needs Improvement | Both report flows now use React handlers with pending/success/error UI and controlled fields. Their injected submitters intentionally return a not-connected error because no report endpoint/upload contract exists. | Define the report API and upload policy, then replace the unavailable submitters. | High |
| Passed | `INTERACTION_INVENTORY.md` records controls across all 17 screens and distinguishes migrated behavior from prototype-only controls. | Update the inventory as route and interaction decisions are confirmed. | Medium |
| Passed | The Next app uses focused component modules, React hooks, and a small reporting service boundary. | Keep domain requests in focused service functions; add shared state only when cross-route behavior requires it. | Low |

### React migration readiness

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Passed | The storefront and both reporting slices have been converted to JSX and use CSS Modules. | Preserve the static prototypes as visual references while migrating additional routes. | Low |
| Passed | Item-sheet and reporting interactions now use React-owned state and handlers; the migrated app does not copy the prototype DOM listeners. | Keep one state owner per interactive flow. | Low |
| Needs Improvement | The Next App Router now maps the storefront and two report flows; the other 13 prototype screens remain unassigned and product flow/navigation destinations are not confirmed. | Confirm the route and flow map before adding routes; continue using the existing Next App Router. | High |
| Needs Improvement | Cart state is route-local and in-memory; delivery, order, and support state remain in prototype screens. | Keep route-local state until confirmed journeys require sharing; define persistence and transitions before adding global state. | High |
| Needs Improvement | The two migrated report forms have controlled state and client validation, but report submission and photo upload are unavailable; delivery forms are still prototypes. | Confirm validation, upload, and success/error contracts before connecting form services. | Medium |
| Passed | Screen boundaries make incremental migration practical. | Migrate vertical slices with one shared layout and a small number of components first. | Low |

### Backend integration readiness

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Needs Improvement | No API calls, Express routes, MongoDB models, or environment configuration are present in this directory. | Treat API and persistence requirements as undecided; define contracts from confirmed product needs before implementing backend. | High |
| Needs Improvement | Placeholders explicitly mention future APIs in reporting scripts; no actual submission contract exists. | Define endpoint, payload, authorization, validation, idempotency, and error response for each required operation. | High |
| Not Applicable | Authentication, roles, and permissions are not evidenced by this frontend. | Do not add auth/role infrastructure until product requirements confirm accounts or protected actions. | Medium |
| Needs Improvement | Forms include user contact/address and report/photo concepts (`delivery-details`, `report-a-problem`), which will require data handling and privacy decisions if persisted. | Minimize collected data, validate server-side, authorize access, and define retention/upload policy before API implementation. | High |
| Passed | `client/app/.env.example` documents the optional public API origin; no credentials are stored in the frontend. | Keep only non-secret API origins client-exposed; keep database credentials and secrets server-side. | High |
| Not Applicable | No direct database access from the frontend exists. | Keep MongoDB access exclusively in Express services/models; expose only validated API responses to React. | Low |

### Performance and accessibility

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Passed | Migrated storefront images use `next/image` with intrinsic dimensions and display-size hints; menu photography is 52–83 KB and rendered below its native source dimensions. | Keep `sizes` aligned with actual layouts and review source weights as routes migrate. | Medium |
| Needs Improvement | A11y labels vary across the 17 prototypes; migrated routes use labels, decorative-image hiding, focus indicators, and reduced-motion rules, but contrast and target sizing had gaps. | Keep auditing keyboard/focus, labels, contrast, touch target size, reduced motion, and screen-reader announcements route by route. | High |
| Passed | The migrated item sheet uses native `dialog.showModal()`, which supplies modal focus containment and return-to-trigger behavior; it now explicitly focuses the close control when opened. | Preserve native modal behavior and check it on supported target browsers. | High |
| Needs Improvement | Mobile breakpoints exist, but no evidence of cross-browser/device verification is available. | Validate narrow phones, larger phones/tablets, short viewports, and current target browsers after each vertical slice. | Medium |
| Needs Improvement | SEO metadata is limited to page titles in static prototypes; no description/social metadata or route strategy is evident. | Decide whether screens are public/indexable. Add route metadata only where public SEO is a product requirement; transactional app pages can be noindex. | Low |
| Needs Improvement | No tests or build/quality automation are present in this directory. | Add focused component/flow tests and lint/build checks as part of the new app setup, once the migration workflow is chosen. | Medium |

### Code quality and maintainability

| Status | Finding | Recommended action | Priority |
|---|---|---|---|
| Passed | The migrated Next route composes one `StorePage` and an `ItemSheetDialog`; storefront markup is not duplicated in the app. The two static prototype documents remain as visual references. | Keep the dialog composed under the single storefront when the flow is extended. | Critical |
| Needs Improvement | Repeated declarations and later overrides remain in legacy prototype CSS (`home.css`, `area-picker.css`, `item-sheet/styles.css`). The migrated app uses scoped CSS Modules and does not import those stylesheets. | Refactor prototype CSS only when that screen migrates and its visual baseline can be compared. | Medium |
| Passed | The migrated app uses feature/component folders, TypeScript component names, and CSS Module names consistently. Prototype filenames remain varied for source traceability. | Keep the app convention as routes and features are added. | Low |
| Passed | The static source remains readable and the route inventory maps migrated screens to their source prototypes. | Keep prototype references accurate as routes migrate. | Low |
| Not Applicable | No unused asset can be confirmed from static reference checks alone. | Use build-time asset/reference analysis plus visual product review before deleting files. | Low |

## C. Recommended production structure

This is a target shape, not a claim about the present repository. Keep frontend and backend independently buildable and deployable. A monorepo is reasonable if both applications will be maintained together.

```text
opennow/
├── apps/
│   ├── web/                         # React customer interface
│   │   ├── public/                  # Files served by URL without bundler imports
│   │   ├── src/
│   │   │   ├── app/                 # App bootstrap, providers, route table
│   │   │   ├── routes/              # Route-level page components
│   │   │   │   ├── home/
│   │   │   │   ├── shop/
│   │   │   │   ├── cart/
│   │   │   │   ├── delivery/
│   │   │   │   ├── orders/
│   │   │   │   └── support/
│   │   │   ├── layouts/             # AppShell, commerce layout, flow layout
│   │   │   ├── components/          # Reused UI primitives and composed widgets
│   │   │   ├── features/            # cart/, catalog/, delivery/, support/ logic
│   │   │   ├── hooks/               # Shared hooks with actual repeated use
│   │   │   ├── services/            # HTTP client and domain API functions
│   │   │   ├── assets/              # Imported images/icons/fonts grouped by feature
│   │   │   ├── styles/              # reset, tokens, global typography
│   │   │   └── types/               # Shared API/UI types, if TypeScript is adopted
│   │   └── package.json
│   └── api/                         # Express API; separate deployable process
│       ├── src/
│       │   ├── config/              # Environment parsing, database connection
│       │   ├── routes/              # HTTP route declarations
│       │   ├── controllers/         # Request/response orchestration
│       │   ├── services/            # Business rules and integrations
│       │   ├── models/              # Mongoose schemas, only if MongoDB is chosen
│       │   ├── middleware/          # Auth, validation, errors, rate limits
│       │   ├── validators/          # Request schemas
│       │   └── app.js               # Express composition
│       └── package.json
├── packages/
│   └── contracts/                   # Optional shared API schemas/types
├── docs/                            # Screen map, API contracts, migration decisions
└── package.json                     # Optional workspace scripts
```

Use `routes/` for complete screens, `layouts/` for repeated page framing, and `components/` for demonstrated reuse. Keep domain behavior in `features/` rather than turning every visual region into a global component. A `services/` module should call APIs and normalize errors; it should not contain presentation state. Server controllers should stay thin and delegate rules to services. MongoDB is an implementation choice, not a requirement established by the current files.

## D. Component extraction plan

| Existing source evidence | Suggested component | Responsibility and suggested props | Placement / scope |
|---|---|---|---|
| `mobile/home/home.html`, `mobile/delivered/delivered.html`, `mobile/other-states/other-states.html`, `mobile/rider-at-the-door/rider-at-the-door.html` bottom navs | `BottomNavigation` | Render nav items; props: `items`, `activeItem`, `ariaLabel`. Use links for navigation. | `components/navigation/`; shared |
| Header/back patterns across `area-picker`, `cart`, `delivery-details`, `inquiry-form`, status/report screens | `ScreenHeader` | Consistent title/back/action slots; props: `title`, `backTo` or `onBack`, `actions`. | `components/navigation/`; shared where layout matches |
| `home.html` restaurant rows | `RestaurantCard` | Display restaurant identity, category, rating, ETA/delivery and status; props: `restaurant`, `onSelect`. | `features/catalog/components/`; reusable in catalog screens |
| `shop-page/index.html` and `item-sheet/index.html` menu rows | `MenuItemCard` | Render item and trigger selection; props: `item`, `onSelect`, `onAdd`. | `features/catalog/components/`; shared within catalog |
| Storefront duplicated across `shop-page` and `item-sheet` | `StorePage` | Own store header, summary, tabs, categories, menu, and cart dock; props: `store`, `categories`, `items`, `cartSummary`. | `routes/shop/` composition; route-specific page |
| Modal markup in `item-sheet/index.html`, behavior in `item-sheet/app.js` | `ItemSheetDialog` | Accessible dialog with selected options, quantity, note and total; props: `item`, `open`, `onClose`, `onAddToCart`. | `features/cart/components/`; reusable for menu items |
| `cart.html` and item sheet quantity controls | `QuantityControl` | Increment/decrement with minimum and accessible label; props: `value`, `min`, `onChange`, `label`. | `components/forms/`; shared |
| `delivery-details/delivery.html`, `report-a-problem.html` | `FormField` / `FilePickerField` | Label, hint, error, input; file picker gets `accept`, `files`, `onChange`. | `components/forms/`; shared primitives, forms remain page-specific |
| Cart, order review, and status sections | `OrderSummary` | Present items/fees/total consistently; props: `items`, `fees`, `total`, optional edit actions. | `features/cart/components/`; shared only where data/meaning aligns |
| Status and delivery screens | `OrderStatusTimeline` | Display status steps and current step; props: `steps`, `currentStatus`. | `features/orders/components/`; domain shared |
| Distinct inquiry conversation and delivery map artwork | No global abstraction initially | Keep unique content and behavior local until a second real use case appears. | Page-specific |

## E. Asset migration plan

Current broad groups worth preserving:

- `assets/icons/` is already categorized (`navigation`, `category-home`, `category-shop`, `status`, `utility`, `other`). Move feature-specific icons closer to a feature only if that improves ownership; keep truly shared icons in a shared location.
- `assets/graphics-illustrations/mobile/` contains screen and feature imagery, including `delivered`, `order-status`, `text-code`, `delivery-details`, `report-a-problem`, `business-page`, `home-page`, and `shop-page`.
- `assets/logo/` and `assets/restaurant-logos/mobile/` are good candidates for brand and catalog asset groups.

Recommended target grouping:

```text
src/assets/
├── brand/                 # OpenNow logo variants
├── icons/                 # Shared UI icons; descriptive kebab-case
├── catalog/               # Restaurant logos, food/menu photography
├── illustrations/         # Empty states, delivery/report illustrations
└── fonts/                 # Only approved self-hosted fonts
```

Use imported assets for bundled UI resources referenced by components; use `public/` only for assets that need stable direct URLs or are not naturally imported. Store user-uploaded photos and frequently updated/catalog-scale imagery in object storage/CDN once a backend exists, not in the frontend bundle. Keep stable product illustrations and logos local unless size/deployment requirements suggest otherwise. Do not put secrets or private user data in either location.

The asset pass created `ASSET_MANIFEST.md` and `scripts/check-asset-references.mjs`, moved menu photography into `assets/catalog/menu-items`, normalized inconsistent names with a reference map, and copied the storefront subset into Next's `app/public/assets`. The migrated storefront declares intrinsic dimensions through `next/image`; remaining prototype image sizing and unused/visually redundant assets still need review before deletion or broader optimization.

## F. Technical debt and risk assessment

| Risk | Evidence | Impact | Mitigation |
|---|---|---|---|
| Prototype storefront duplication | `shop-page/index.html` and `item-sheet/index.html` share the storefront; item-sheet CSS extends the other screen's base with modal rules. The migrated Next app already has one `StorePage` with a child dialog. | Keep the prototype copies for reference, and migrate future storefront changes through the single app composition. | Low |
| Legacy prototype DOM behavior | `item-sheet/app.js` mutates text, image markup, classes, styles, body scroll, and dispatches a custom event. The migrated app uses React state and a typed cart callback. | The imperative script remains only in the visual reference prototype. | Keep new behavior in React state and callbacks. |
| Placeholder actions | Multiple buttons are inert and scripts contain “connect API/navigation” comments. | Visual parity can be mistaken for feature parity. | Maintain a control/action matrix and scope functional acceptance explicitly. |
| CSS override drift | Repeated body rules and later repeated breakpoint blocks in several stylesheets. | Unexpected visual regressions when shared styles are introduced. | Migrate screen by screen with screenshots and keep page modules scoped. |
| Accessibility gaps | Invalid image sources, generic alt text, non-button back control, missing labels, no evident modal focus management. | Keyboard/screen-reader barriers and potentially inaccessible forms/dialogs. | Address semantic basics and dialog/form behavior during each vertical slice. |
| Undefined domain/API model | No API, data model, auth, or backend code exists in inspected directory. | Premature schemas/routes may encode assumptions and require rework. | Confirm required user journeys and define API contracts before implementing Express/MongoDB. |
| Asset provenance and usage uncertainty | No duplicate hashes; no authoritative unused-asset inventory or rights metadata. | Removing or externally serving assets could break screens or introduce licensing/privacy concerns. | Verify usage and ownership before deletion or CDN migration. |

## G. Prioritized migration roadmap

| Phase | Objectives and tasks | Dependencies | Completion criteria |
|---|---|---|---|
| 1. Audit and documentation | Inventory 17 screens, flows, interactions, asset paths, and design tokens; capture current render baselines. | Existing prototype and product owner clarification for intended behaviors. | Route/flow map, control matrix, asset map, and baseline screenshots exist. |
| 2. Project cleanup | Normalize asset naming and resolve local references; remove only verified unused material; resolve semantic issues as screens are touched. | Phase 1 inventory. | No broken local references; source/prototype map remains traceable; deletion decisions are evidenced. |
| 3. Asset reorganization | Group and rename by role/feature, optimize images, define import/public rules, preserve licensing/provenance. | Reference map from Phase 1. | All references resolve; optimized assets display correctly at target sizes. |
| 4. Component identification and extraction | Define shared shell, header/nav, restaurant/menu cards, quantity control, and form primitives; keep unique sections local. | Component plan and visual tokens. | Repeated patterns have one implementation and variant rules are documented. |
| 5. React project setup | Add app package, build/lint tooling, routing approach, CSS Modules, global tokens, and development scripts. | Scope/deployment decision; confirm framework expectation. | Empty app boots, route shell renders, environment/config boundaries are documented. |
| 6. HTML-to-JSX migration | Migrate a thin vertical slice first (home → shop → item sheet or one standalone flow); translate imperative interactions into React state. | React shell and component baseline. | Selected slice matches prototype visuals and its documented controls work without direct DOM mutation. |
| 7. CSS migration and standardization | Move screen styles to CSS Modules; centralize stable tokens; resolve overrides and responsive exceptions. | Migrated JSX and visual baseline. | No unintended cross-route styling; viewport checks match agreed baseline. |
| 8. Routing and app architecture | Add confirmed routes/layouts and shared state only where journeys require it; implement back/forward and deep links. | Product flow map. | Every migrated navigation path resolves, refresh/deep-link behavior works, and state ownership is explicit. |
| 9. Backend integration preparation | Define API contracts for confirmed catalog/cart/delivery/order/report actions; decide auth and data retention only when needed. | Product requirements and security/privacy decisions. | Versioned request/response contracts, validation rules, and error behavior are reviewed before endpoint implementation. |
| 10. Testing, optimization, final validation | Add unit/flow coverage for migrated interactions, accessibility checks, responsive/browser review, image performance review. | Migrated routes and defined acceptance criteria. | Critical journeys pass, accessibility issues are triaged, no broken assets/routes, and bundle/performance targets are recorded. |

## Recommended technology choices

- **React:** appropriate for converting repeated interactive screens into stateful components. Start with functional components and hooks.
- **React Router:** use if the chosen app setup is a plain Vite SPA and the 17 screens need client-side routing. If the team selects a framework with routing built in, use that framework’s router instead. This directory does not establish a Next.js requirement.
- **CSS Modules plus a small global token file:** best fit for the existing hand-authored CSS and page-scoped styles. This provides isolation without a utility-CSS rewrite. Keep existing CSS values and translate incrementally. Avoid introducing a component library until design/product needs justify it.
- **TypeScript:** recommended for new frontend/API boundaries and cart/order payloads, especially once contracts are defined; it is optional for the initial static visual slice if the team needs a short transition. No TypeScript files currently exist here.
- **State:** React local state for dialog/form UI; a small context or feature-level store for cart state if shared across routes. Do not add Redux/Zustand before demonstrated complexity.
- **API client:** native `fetch` behind focused service functions is sufficient initially. Add a larger client library only if interceptors, retries, caching, or request lifecycle needs justify it.
- **Express and MongoDB:** sensible only if the product needs a custom API and document persistence. The current directory confirms neither. Keep the API separately deployable; validate all input server-side and never expose DB credentials to the browser.
- **Forms:** native HTML constraints and reusable labeled fields first. Add a form library if the real flows require complex conditional validation or large forms.

## Overall readiness and exact next steps

**Readiness assessment:** Moderate for frontend migration, low for MERN/backend integration. The app shell, storefront/item dialog, and two reporting slices are already migrated. Keep the current designs and screen-level flow as the source of truth where behavior is not yet specified, and continue feature by feature from product-confirmed journeys.

### Migration findings to track

1. Define the route and user-flow map for the 17 screens.
2. Specify which current controls are intended to work versus decorative prototype controls.
3. The shop/item-sheet composition is consolidated in the Next app; preserve the prototype files as visual references.
4. Keep the storefront back-icon references valid and continue checking local paths after asset moves.
5. Inventory and document repeated shared navigation/header/card/form patterns.
6. Define a small token set and CSS Module migration rules from observed styles.
7. Make form labels, button types, and interactive semantics consistent.
8. Plan accessible item-sheet dialog focus behavior and state reset/cleanup.
9. Decide whether catalog/cart/delivery/report data actually requires APIs, accounts, persistence, or uploads.
10. Establish visual and interaction acceptance criteria before choosing backend models or removing assets.

### Remaining next steps

1. Confirm the remaining route/flow and interaction decisions with product owners; the prototype and migrated-slice map is recorded in `INTERACTION_INVENTORY.md`.
2. Confirm expected behavior for cart, checkout, delivery address, order tracking, and support/report submission.
3. Record current mobile screenshots for representative screens and create an asset reference manifest.
4. Fix the two invalid image references and the double-main landmark during a cleanup pass.
5. The React app and storefront vertical slice are in place; migrate remaining screens by confirmed product flow.
6. Define backend API contracts from confirmed actions, then decide Express/MongoDB models and authentication scope.

