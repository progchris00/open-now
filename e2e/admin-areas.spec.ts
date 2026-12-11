import { expect, test } from "@playwright/test";

import { seed, signIn } from "./tests/seed";

/** AD1: the admin sees the areas map and what a bigger radius would do. */
test("admin previews a moved area", async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const data = seed();
  const base = baseURL ?? "http://127.0.0.1:8080";
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1440, height: 900 } });
  await signIn(context, base, data.sessions.admin);
  const page = await context.newPage();

  await page.goto("/admin/areas");
  await expect(page.getByRole("region", { name: "Areas map" })).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).first().click();
  const radius = page.getByLabel("Radius (km)");
  const before = Number(await radius.inputValue());
  await radius.fill(String(before + 1));
  const preview = page.getByLabel("Change preview");
  await expect(preview.getByText(/Before:/)).toBeVisible();
  await expect(preview.getByText(/in this area/)).toBeVisible({ timeout: 15_000 });
  // Nothing is saved: other tests use the seeded area.
  await page.getByRole("button", { name: "Cancel" }).click();
  await context.close();
});
