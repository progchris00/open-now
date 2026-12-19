import { expect, test } from "@playwright/test";

import { open } from "./tests/ready";
import { seed, signIn } from "./tests/seed";

/** L1: a customer messages the shop; the shop replies from its inbox. */
test("customer and shop chat", async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const data = seed();
  const base = baseURL ?? "http://127.0.0.1:8080";
  const viewport = { width: 1440, height: 900 };
  const customerContext = await browser.newContext({ baseURL: base, viewport });
  const shopContext = await browser.newContext({ baseURL: base, viewport });
  await signIn(customerContext, base, data.sessions.customer);
  await signIn(shopContext, base, data.sessions.merchant);
  const customer = await customerContext.newPage();
  const shop = await shopContext.newPage();

  await open(customer, `/shops/${data.shop_id}`);
  await customer.getByRole("button", { name: "Message the shop" }).click();
  await customer.getByLabel("Message").fill("Open until what time?");
  await customer.getByRole("button", { name: "Send" }).click();
  await expect(customer.getByText("Open until what time?")).toBeVisible();

  await open(shop, "/merchant/chat");
  await shop.getByRole("button", { name: /Question/ }).first().click();
  await expect(shop.getByText("Open until what time?")).toBeVisible();
  await shop.getByLabel("Message").fill("Until 9 pm po");
  await shop.getByRole("button", { name: "Send" }).click();

  await expect(customer.getByText("Until 9 pm po")).toBeVisible({ timeout: 20_000 });
  await customerContext.close();
  await shopContext.close();
});
