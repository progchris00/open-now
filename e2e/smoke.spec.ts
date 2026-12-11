import { expect, test } from "@playwright/test";


for (const viewport of [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
]) {
  test(`status page loads at ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/status");

    await expect(
      page.getByRole("heading", { name: "OpenNow system health" }),
    ).toBeVisible();
    await expect(page.getByText("Database", { exact: true })).toBeVisible();
  });
}


/** S1-03.2: run after every deploy (PLAYWRIGHT_BASE_URL = the site). */
test("the API answers healthy", async ({ request }) => {
  const reply = await request.get("/api/health");

  expect(reply.ok()).toBe(true);
  expect(await reply.json()).toMatchObject({ status: "ok", database: "ok" });
});
