import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/**
 * UI87-5: axe on the settled page. Entrances (a fade, a rise) finish first, so
 * contrast is read on the final colours, not a frame caught mid-fade. Endless
 * animations (a pulse, a spinner) are not waited for.
 */
export async function axe(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) =>
          Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity),
        )
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  return new AxeBuilder({ page }).analyze();
}
