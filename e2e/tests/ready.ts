import { expect, type Locator, type Page } from "@playwright/test";

/**
 * UI10-9: open a page and wait until React has taken it over
 * (<html data-hydrated>), so the first click is never lost.
 */
export async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator("html[data-hydrated='true']")).toHaveCount(1, { timeout: 30_000 });
}

/**
 * Wait for the button (lists load after the page), then click until it goes
 * away; a first click lost on CI is retried.
 */
export async function clickUntilGone(button: Locator, timeout = 30_000) {
  await expect(button.first()).toBeVisible({ timeout });
  await expect(async () => {
    if (await button.count()) await button.first().click({ timeout: 5_000 });
    await expect(button).toHaveCount(0, { timeout: 5_000 });
  }).toPass({ timeout });
}

/** UI15-3: choose Province → City/Municipality → Barangay in a PlacePicker. */
export async function pickPlace(page: Page, barangay = "Poblacion", city = "Kalibo", province = "Aklan") {
  await page.getByRole("combobox", { name: "Province" }).selectOption({ label: province });
  const cityBox = page.getByRole("combobox", { name: "City / Municipality" });
  await expect(cityBox.locator("option", { hasText: city })).toHaveCount(1);
  await cityBox.selectOption({ label: city });
  const barangayBox = page.getByRole("combobox", { name: "Barangay" });
  await expect(barangayBox.locator("option", { hasText: new RegExp(`^${barangay}$`) })).toHaveCount(1);
  await barangayBox.selectOption({ label: barangay });
}
