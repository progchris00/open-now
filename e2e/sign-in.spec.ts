import { axe } from "./tests/axe";
import { expect, test } from "@playwright/test";


for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]) {
  test(`sign-in asks for the number, then the code at ${viewport.width} px (S1-10)`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/sign-in");

    await expect(page.getByRole("heading", { name: "Continue to Openow" })).toBeVisible();
    expect(await axe(page)).toMatchObject({ violations: [] });

    // A fresh number each run, so the resend timer never blocks a rerun.
    const number = `0917${String(Date.now()).slice(-7)}`;
    await page.getByLabel("Mobile number").fill(number);
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.getByLabel("6-digit code")).toBeVisible();
    expect(await axe(page)).toMatchObject({ violations: [] });
  });
}

// I18N-1b: Tagalog is the default for a first visit; the suite pins English with
// the openow_lang cookie (playwright.config.ts), so this test clears it.
test("a first visit is in Tagalog", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/join");
  await expect(page.locator("html")).toHaveAttribute("lang", "fil");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Paano mo gagamitin ang Openow?");
  await context.close();
});
