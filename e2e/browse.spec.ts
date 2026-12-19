import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";


for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]) {
  test(`customer picks an area at ${viewport.width} px (S1-09)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Where are you?" })).toBeVisible();
    expect(await new AxeBuilder({ page }).analyze()).toMatchObject({ violations: [] });

    await page.getByRole("button", { name: /Kalibo/ }).click();
    await expect(page.getByRole("heading", { name: "Shops in Kalibo" })).toBeVisible();

    const phone = page.getByRole("navigation", { name: "Main (phone)" });
    const desktop = page.getByRole("navigation", { name: "Main" });
    if (viewport.width >= 1280) {
      await expect(desktop).toBeVisible();
      await expect(phone).toBeHidden();
    } else {
      await expect(phone).toBeVisible();
    }

    await page.reload();
    await expect(page.getByRole("heading", { name: "Shops in Kalibo" })).toBeVisible();
    expect(await new AxeBuilder({ page }).analyze()).toMatchObject({ violations: [] });
  });
}
