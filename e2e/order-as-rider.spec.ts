import { expect, test } from "@playwright/test";

import { open } from "./tests/ready";
import { orderCode, seed, signIn } from "./tests/seed";


/** X1, M8: a rider can order food like a customer and go back to rider mode. */
test("a rider orders food and goes back to rider mode", async ({ browser, baseURL }) => {
  const data = seed();
  const base = baseURL ?? "http://127.0.0.1:8080";
  const context = await browser.newContext({
    baseURL: base,
    viewport: { width: 1440, height: 900 },
    geolocation: { latitude: data.customer_pin.lat, longitude: data.customer_pin.lng },
    permissions: ["geolocation"],
  });
  await signIn(context, base, data.sessions.rider);
  const page = await context.newPage();

  await open(page, `/shops/${data.shop_id}`);
  await page.getByRole("button", { name: /Chicken adobo/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Add to cart/ }).click();
  await page.getByRole("link", { name: /View cart/ }).first().click();
  await page.getByRole("link", { name: "Checkout" }).click();
  await page.getByLabel("Full name").fill("Rider Ordering");
  await page.getByLabel("Barangay").fill("Poblacion");
  await page.getByLabel("Street and house number").fill("1 Rizal St.");
  await page.getByLabel("Landmark").fill("Gate");
  await page.getByRole("button", { name: "Use my location" }).click();
  await page.getByRole("button", { name: /Place order/ }).click();
  // C2: everything is confirmed in a dialog before the order is placed.
  await page.getByRole("button", { name: "Confirm and place" }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  // C3: the order waits for the SMS code before the shop sees it.
  const orderId = Number(page.url().split("/").at(-1));
  await page.getByLabel("6-digit code").fill(orderCode(orderId));
  await page.getByRole("button", { name: "Yes, it's my order" }).click();
  await expect(page.getByRole("dialog", { name: "Is this your order?" })).toHaveCount(0);

  // M8: the bar turns Customer mode off; the switch lives in the account.
  await page.getByRole("button", { name: "Back to rider mode" }).click();
  await expect(page).toHaveURL(/\/rider$/);
  await expect(page.getByRole("link", { name: "Order food" })).toHaveCount(0);
  await page.goto("/rider/account");
  await expect(page.getByRole("switch", { name: "Customer mode" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await context.close();
});
