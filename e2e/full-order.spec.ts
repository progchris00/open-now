import { expect, type Page, test } from "@playwright/test";

import { clickUntilGone, open, pickPlace } from "./tests/ready";
import { orderCode, seed, signIn } from "./tests/seed";


/**
 * S4-13.1: the whole cash-on-delivery order, at phone and desktop sizes.
 *
 * The sample order: 1 × Chicken adobo ₱250 + 3 × Garlic rice ₱95 = ₱535,
 * delivery ₱59 (2 km), service fee ₱5: total ₱599. The customer pays with
 * ₱1,000 and gets ₱401 change. The rider pays the shop ₱540 at pickup and,
 * starting with ₱1,000, ends with ₱1,059.
 */
/** R2: a small real PNG (8x8, green) for the proof-of-pickup photo. */
const PICKUP_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGPkzvZiwAaYsIoOWgkAm0kA0LB/sv4AAAAASUVORK5CYII=";

/** Phones show one board column at a time, behind tabs. */
async function boardColumn(page: Page, name: string) {
  if ((page.viewportSize()?.width ?? 0) >= 1280) return;
  await page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`full order at ${viewport.width} px`, async ({ browser, baseURL }) => {
    test.setTimeout(180_000);
    const data = seed();
    const base = baseURL ?? "http://127.0.0.1:8080";
    const contexts = await Promise.all(
      (["customer", "merchant", "rider"] as const).map(async (role) => {
        const context = await browser.newContext({
          viewport,
          baseURL: base,
          // C8: the pin is required; "Use my location" puts it in town.
          geolocation: { latitude: data.customer_pin.lat, longitude: data.customer_pin.lng },
          permissions: ["geolocation"],
        });
        await signIn(context, base, data.sessions[role]);
        return context;
      }),
    );
    const [customer, merchant, rider] = await Promise.all(contexts.map((c) => c.newPage()));

    // Customer: the shop, the cart, checkout.
    await open(customer, `/shops/${data.shop_id}`);
    await customer.getByRole("button", { name: /Chicken adobo/ }).click();
    await customer.getByRole("dialog").getByRole("button", { name: /Add to cart/ }).click();
    await customer.getByRole("button", { name: /Garlic rice/ }).click();
    const sheet = customer.getByRole("dialog");
    await sheet.getByRole("button", { name: "More" }).click();
    await sheet.getByRole("button", { name: "More" }).click();
    await sheet.getByRole("button", { name: /Add to cart/ }).click();
    await customer.getByRole("link", { name: /View cart/ }).first().click();
    await customer.getByRole("link", { name: "Checkout" }).click();

    await customer.getByLabel("Full name").fill("E2E Customer");
    await pickPlace(customer);
    await customer.getByLabel("Street and house number").fill("12 Rizal St.");
    await customer.getByLabel("Landmark").fill("Blue gate");
    await customer.getByRole("button", { name: "Use my location" }).click();
    await expect(customer.getByText("₱599.00").first()).toBeVisible();
    await customer.getByRole("radio", { name: /1,000/ }).check();
    await expect(customer.getByText("Your change: ₱401.00")).toBeVisible();
    await customer.getByRole("button", { name: /Place order/ }).click();
    // C2: everything is confirmed in a dialog before the order is placed.
    await customer.getByRole("button", { name: "Confirm and place" }).click();
    await expect(customer).toHaveURL(/\/orders\/\d+$/);
    // C3: the order waits for the SMS code before the shop sees it.
    const orderId = Number(customer.url().split("/").at(-1));
    await customer.getByLabel("6-digit code").fill(orderCode(orderId));
    await customer.getByRole("button", { name: "Yes, it's my order" }).click();
    await expect(customer.getByRole("dialog", { name: "Is this your order?" })).toHaveCount(0);

    // Shop: accept, prepare, ready.
    await open(merchant, "/merchant/orders");
    // Wait for the order to load, then until it has left New, before opening
    // the next column; a first click lost on CI is retried (UI10-9).
    await clickUntilGone(merchant.getByRole("button", { name: "Accept" }));
    await boardColumn(merchant, "Preparing");
    await merchant
      .getByRole("button", { name: "Start preparing" })
      .click({ timeout: 30_000 });
    await merchant.getByRole("button", { name: "Mark Ready" }).click({ timeout: 30_000 });

    // Rider: the offer, then pay ₱540 at pickup.
    await rider.goto("/rider");
    await expect(rider.getByText("₱540.00").first()).toBeVisible({ timeout: 30_000 });
    // UI84-4: a touch must be held for 600ms to accept.
    const accept = rider.getByRole("dialog", { name: "New delivery" }).getByRole("button", { name: "Hold to accept" });
    const box = (await accept.boundingBox())!;
    await rider.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await rider.mouse.down();
    await rider.waitForTimeout(900);
    await rider.mouse.up();
    // UI41-2: the delivery is on Ride; money steps are swiped or pressed twice.
    await expect(rider.getByRole("heading", { name: "Go to the shop" })).toBeVisible();
    const pay = rider.getByRole("button", { name: /^Paid the shop ₱540\.00/ });
    await pay.click();
    await pay.click();
    await expect(rider.getByText(/Paid. Waiting for the shop/)).toBeVisible();

    // Shop: the cash arrived.
    await merchant.reload();
    await boardColumn(merchant, "Ready");
    await merchant.getByRole("button", { name: "Cash received" }).click();

    // Customer: pay at the door.
    await customer.reload();
    await expect(customer.getByRole("region", { name: "Pay at the door" })).toContainText("₱599.00");
    await expect(customer.getByText("Your change: ₱401.00")).toBeVisible();

    // Rider: R2 proof-of-pickup photo first, then collect ₱1,000, give ₱401, Delivered.
    await rider.reload();
    await rider.getByLabel("Photo of the order").setInputFiles({
      name: "order.png",
      mimeType: "image/png",
      buffer: Buffer.from(PICKUP_PNG, "base64"),
    });
    await expect(rider.getByRole("img", { name: "Pickup photo preview" })).toBeVisible();
    await rider.getByRole("button", { name: "Use this photo" }).click();
    await expect(rider.getByRole("heading", { name: "Go to the customer" })).toBeVisible();
    // RD1: directions to the customer on our own map (no router in CI: a
    // straight line from the shop).
    await expect(rider.getByRole("region", { name: "Directions" })).toContainText("To the customer");
    await expect(rider.getByText("Photo saved. Start directions to the customer.")).toBeVisible();
    const collect = rider.getByRole("button", { name: /^Collected ₱1,000\.00/ });
    await collect.click();
    await collect.click();
    // UI11-3: a photo of the package at the door before Delivered.
    await rider.getByLabel("Photo at the door").setInputFiles({
      name: "door.png",
      mimeType: "image/png",
      buffer: Buffer.from(PICKUP_PNG, "base64"),
    });
    await rider.getByRole("button", { name: "Use this photo" }).click();
    const done = rider.getByRole("button", { name: /^Mark delivered/ });
    await done.click();
    await done.click();
    await expect(rider.getByText("Delivered. You earned ₱59.00.")).toBeVisible();
    await rider.goto("/rider");
    // UI1: cash on hand shows in the online line and, once earnings load,
    // in the Today summary too; either proves the money moved.
    await expect(rider.getByText("₱1,059.00").first()).toBeVisible();

    // Customer: the Delivered record.
    await customer.reload();
    const record = customer.getByRole("region", { name: "Delivered" });
    await expect(record).toContainText("Total₱599.00");
    await expect(record).toContainText("Paid₱1,000.00");
    await expect(record).toContainText("Change₱401.00");

    // Customer: C9 review of the delivered order.
    await customer.getByRole("button", { name: "5 of 5" }).first().click();
    await customer.getByRole("button", { name: "Send review" }).click();
    await expect(customer.getByRole("heading", { name: "Your review" })).toBeVisible();

    await Promise.all(contexts.map((context) => context.close()));
  });
}
