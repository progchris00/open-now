import AxeBuilder from "@axe-core/playwright";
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

    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    expect(await new AxeBuilder({ page }).analyze()).toMatchObject({ violations: [] });

    // A fresh number each run, so the resend timer never blocks a rerun.
    const number = `0917${String(Date.now()).slice(-7)}`;
    await page.getByLabel("Mobile number").fill(number);
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.getByLabel("6-digit code")).toBeVisible();
    expect(await new AxeBuilder({ page }).analyze()).toMatchObject({ violations: [] });
  });
}
