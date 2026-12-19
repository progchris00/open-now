/**
 * UI36-7: the admin flows that must never break, on every CI run:
 * password and authenticator sign-in; adding an admin who sets up from
 * the texted link (with the step-up code); roles refused outside their
 * role; the idle warning.
 */
import { expect, test } from "@playwright/test";

import { localNumber, prepareAdmin, setupLink, testMobile, totp } from "./tests/admin";
import { seed, signIn } from "./tests/seed";

const PASSWORD = "a long e2e admin passphrase";

test("signs in with a password and an authenticator code", async ({ browser, baseURL }) => {
  const data = seed();
  const admin = prepareAdmin(data.sessions.admin, "full", PASSWORD);
  const page = await (await browser.newContext({ baseURL })).newPage();
  await page.goto("/admin/login");
  await page.getByLabel("Mobile number").fill(localNumber(admin.mobile));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Enter your authenticator code" })).toBeVisible();
  await page.getByLabel("Digit 1 of 6").pressSequentially(totp(admin.secret));
  await page.waitForURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
});

test("adds an admin who sets up from the texted link", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const data = seed();
  const admin = prepareAdmin(data.sessions.admin, "full");
  const context = await browser.newContext({ baseURL });
  await signIn(context, baseURL ?? "", data.sessions.admin);
  const page = await context.newPage();
  await page.goto("/admin/team");
  await page.getByRole("button", { name: "Add admin" }).click();
  const form = page.getByRole("dialog", { name: "Add an admin" });
  const mobile = testMobile();
  await form.getByLabel("Name").fill("E2E Finance");
  await form.getByLabel("Mobile").fill(mobile);
  await form.getByLabel("Role").selectOption("finance");
  await form.getByRole("button", { name: "Add admin" }).click();
  await page.getByRole("alertdialog", { name: "Add E2E Finance as Finance?" }).getByRole("button", { name: "Add and send link" }).click();
  // Adding an admin is risky: the authenticator code again.
  const stepUp = page.getByRole("dialog", { name: "Confirm it's you" });
  await stepUp.getByLabel("Digit 1 of 6").pressSequentially(totp(admin.secret));
  await stepUp.getByRole("button", { name: "Continue" }).click();
  await expect(form.getByText(/The setup link was sent to/)).toBeVisible();

  const link = setupLink(`+63${mobile.slice(1)}`);
  const setup = await (await browser.newContext({ baseURL })).newPage();
  await setup.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(setup.getByText("Step 1 of 3")).toBeVisible();
  const secret = (await setup.locator("code").textContent())?.trim() ?? "";
  await setup.getByLabel("Digit 1 of 6").pressSequentially(totp(secret));
  await setup.getByRole("button", { name: "Confirm" }).click();
  await expect(setup.getByText("Step 2 of 3")).toBeVisible();
  await setup.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await setup.getByLabel("New password again").fill(PASSWORD);
  await setup.getByRole("button", { name: "Set password" }).click();
  await expect(setup.getByText("Step 3 of 3")).toBeVisible();
  await setup.getByLabel("I've put them somewhere safe").check();
  await setup.getByRole("button", { name: "I saved them" }).click();
  await setup.waitForURL(/\/admin$/);
  await expect(setup.getByText(/Finance access: you can see everything/)).toBeVisible();
});

for (const role of ["finance", "viewer"]) {
  test(`${role} is refused outside their role`, async ({ browser, baseURL }) => {
    const data = seed();
    prepareAdmin(data.sessions.admin, role);
    const context = await browser.newContext({ baseURL });
    await signIn(context, baseURL ?? "", data.sessions.admin);
    const page = await context.newPage();
    await page.goto("/admin/team");
    await expect(page.getByRole("table", { name: "Admin team" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add admin" })).toHaveCount(0);
    // The server refuses too, whatever the screen shows.
    const refused = await page.evaluate(async () => {
      const token = document.cookie.match(/csrftoken=([^;]+)/)?.[1] ?? "";
      const reply = await fetch("/api/admin/team", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRFToken": decodeURIComponent(token) },
        body: JSON.stringify({ name: "Nope", mobile: "09990000000", access: "full" }),
      });
      return { status: reply.status, body: (await reply.json()) as { code?: string } };
    });
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe("role_cannot");
  });
}

test("warns before signing out an idle admin", async ({ browser, baseURL }) => {
  const data = seed();
  const context = await browser.newContext({ baseURL });
  await signIn(context, baseURL ?? "", data.sessions.admin);
  const page = await context.newPage();
  await page.clock.install();
  await page.goto("/admin/orders");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.clock.fastForward("29:10");
  const warning = page.getByRole("alertdialog", { name: "Still there?" });
  await expect(warning).toBeVisible();
  await warning.getByRole("button", { name: "Stay signed in" }).click();
  await expect(warning).toBeHidden();
});
