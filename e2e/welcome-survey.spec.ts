import { expect, test } from "@playwright/test";

import { seed, signIn } from "./tests/seed";

/** C6: a new customer answers the welcome survey once, then sees the shops. */
test("a new customer sees the welcome survey once", async ({ browser, baseURL }) => {
  const data = seed();
  const base = baseURL ?? "http://127.0.0.1:8080";
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1440, height: 900 } });
  await signIn(context, base, data.sessions.customer);
  const page = await context.newPage();

  await page.goto("/");
  await page.getByRole("button", { name: /Kalibo/ }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Openow" })).toBeVisible();
  await page.getByRole("button", { name: "Lunch" }).click();
  await page.getByRole("button", { name: "Show my shops" }).click();
  await expect(page.getByRole("heading", { name: "Shops in Kalibo" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Shops in Kalibo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Welcome to Openow" })).toHaveCount(0);
  await context.close();
});
