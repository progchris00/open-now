import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { seed, signIn } from "./tests/seed";


/**
 * S4-15.1: every screen at phone, tablet and desktop widths.
 *
 * - axe-core finds no serious or critical issue;
 * - nothing scrolls sideways;
 * - at desktop width the customer, shop and rider screens use the page,
 *   never a phone-width strip.
 */
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

/** UI7-7: the admin console is also checked at the in-between widths. */
const ADMIN_VIEWPORTS = [
  { width: 360, height: 740 },
  ...VIEWPORTS.slice(0, 2),
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  VIEWPORTS[2],
];

type Role = "guest" | "customer" | "merchant" | "rider" | "admin";

function screens(shopId: number): { role: Role; path: string; desktopWide: boolean }[] {
  return [
    { role: "guest", path: "/", desktopWide: true },
    { role: "guest", path: "/sign-in", desktopWide: false },
    { role: "guest", path: `/shops/${shopId}`, desktopWide: true },
    { role: "guest", path: "/not-my-order", desktopWide: false },
    { role: "guest", path: "/admin/login", desktopWide: false },
    { role: "customer", path: "/cart", desktopWide: true },
    { role: "customer", path: "/orders", desktopWide: true },
    { role: "customer", path: "/account", desktopWide: false },
    { role: "merchant", path: "/merchant", desktopWide: true },
    { role: "merchant", path: "/merchant/orders", desktopWide: true },
    { role: "merchant", path: "/merchant/products", desktopWide: true },
    { role: "merchant", path: "/merchant/hours", desktopWide: true },
    { role: "merchant", path: "/merchant/check-in", desktopWide: true },
    { role: "merchant", path: "/merchant/bill", desktopWide: true },
    { role: "merchant", path: "/merchant/records", desktopWide: true },
    { role: "merchant", path: "/merchant/inquiries", desktopWide: true },
    { role: "merchant", path: "/merchant/chat", desktopWide: true },
    { role: "merchant", path: "/merchant/balik-suki", desktopWide: true },
    { role: "merchant", path: "/merchant/settings", desktopWide: true },
    { role: "guest", path: "/privacy", desktopWide: false },
    { role: "rider", path: "/rider", desktopWide: true },
    { role: "rider", path: "/rider/tasks", desktopWide: true },
    { role: "rider", path: "/rider/wallet", desktopWide: true },
    { role: "rider", path: "/rider/me", desktopWide: true },
    { role: "admin", path: "/admin", desktopWide: true },
    { role: "admin", path: "/admin/approvals", desktopWide: true },
    { role: "admin", path: "/admin/orders", desktopWide: true },
    { role: "admin", path: "/admin/shops-today", desktopWide: true },
    { role: "admin", path: "/admin/money", desktopWide: true },
    { role: "admin", path: "/admin/bills", desktopWide: true },
    { role: "admin", path: "/admin/complaints", desktopWide: true },
    { role: "admin", path: "/admin/reports", desktopWide: true },
    { role: "admin", path: "/admin/settings", desktopWide: true },
    { role: "admin", path: "/admin/security", desktopWide: true },
    { role: "admin", path: "/admin/profile", desktopWide: true },
    { role: "admin", path: "/admin/audit", desktopWide: true },
    { role: "admin", path: "/admin/areas", desktopWide: true },
    { role: "admin", path: "/admin/reviews", desktopWide: true },
  ];
}

/** Loaded, with no loading message left (pages keep polling, so the
network never goes quiet for long). */
async function settle(page: Page) {
  await page.waitForLoadState("load");
  await expect(page.locator("main").first()).toBeVisible();
  await expect(page.locator('[role="status"][aria-busy="true"]')).toHaveCount(0, {
    timeout: 15_000,
  });
}

test("every screen is accessible and responsive at 390, 768 and 1440 px (admin also 360, 1024, 1280)", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(600_000);
  const data = seed();
  const base = baseURL ?? "http://127.0.0.1:8080";
  const contexts = new Map<Role, BrowserContext>();
  for (const role of ["guest", "customer", "merchant", "rider", "admin"] as const) {
    const context = await browser.newContext({ baseURL: base });
    if (role !== "guest") await signIn(context, base, data.sessions[role]);
    contexts.set(role, context);
  }

  const problems: string[] = [];
  for (const screen of screens(data.shop_id)) {
    const page = await contexts.get(screen.role)!.newPage();
    for (const viewport of screen.role === "admin" ? ADMIN_VIEWPORTS : VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(screen.path);
      await settle(page);
      const where = `${screen.path} at ${viewport.width} px`;

      // F1: a crashed or missing page must fail the suite, not pass axe.
      const broken = page.getByRole("heading", { name: /Something went wrong|Page not found/ });
      if (await broken.count()) problems.push(`${where}: shows "${await broken.first().textContent()}"`);

      const results = await new AxeBuilder({ page }).analyze();
      for (const violation of results.violations) {
        if (violation.impact === "serious" || violation.impact === "critical") {
          problems.push(`${where}: ${violation.id} (${violation.nodes.length})`);
        }
      }

      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      if (sideways > 1) {
        // Name the deepest element that sticks out, so a failure says what to fix.
        const culprit = await page.evaluate(() => {
          const name = (el: Element) =>
            `${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").split(" ").slice(0, 5).join(".")} "${(el.textContent ?? "").trim().slice(0, 24)}"`;
          const all = [...document.querySelectorAll("body *")];
          const out = all.filter((el) => el.getBoundingClientRect().right > window.innerWidth + 0.5);
          const wide = all.filter((el) => {
            const style = getComputedStyle(el);
            return style.overflowX === "visible" && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
          });
          const deepest = (list: Element[]) => list.filter((el) => !list.some((o) => o !== el && el.contains(o)));
          return `out: ${deepest(out).slice(0, 3).map(name).join(" | ")}; wide: ${deepest(wide).slice(0, 3).map((el) => `${name(el)} ${el.scrollWidth}>${el.clientWidth}`).join(" | ")}`;
        });
        problems.push(`${where}: scrolls sideways by ${sideways}px (${culprit})`);
      }

      // UI7-7 / UI43-3: on the dashboard the map never runs under recent activity.
      if (screen.path === "/admin" && viewport.width >= 1280) {
        const [main, side] = await Promise.all([
          page.locator("[data-row='live'] > :first-child").boundingBox({ timeout: 10_000 }),
          page.getByRole("complementary", { name: "Recent activity" }).boundingBox({ timeout: 10_000 }),
        ]);
        if (!main || !side || main.x + main.width > side.x) {
          problems.push(`${where}: the main column runs under the side column`);
        }
      }

      if (viewport.width >= 1280 && screen.desktopWide) {
        const main = await page.locator("main").first().boundingBox();
        if (!main || main.width < 900) {
          problems.push(`${where}: content is ${Math.round(main?.width ?? 0)}px wide`);
        }
      }
    }
    await page.close();
  }

  await Promise.all([...contexts.values()].map((context) => context.close()));
  expect(problems).toEqual([]);
});
