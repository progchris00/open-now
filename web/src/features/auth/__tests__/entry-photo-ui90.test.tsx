import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EntryFrame } from "../EntryFrame";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", "..", p), "utf8");

describe("UI90 entry pages: a photo band, one centred card, the site footer", () => {
  it.each([
    ["customer", "/bg/card-customer.webp"],
    ["merchant", "/bg/card-merchant.webp"],
    ["rider", "/bg/card-rider.webp"],
  ] as const)("%s shows its photo on top, decorative", (world, photo) => {
    const { container } = render(<EntryFrame world={world}>form</EntryFrame>);
    // UI92: the photo sits on the stage behind the band and the card: a top band on phones, the whole stage on desktop.
    const stage = container.querySelector("[data-entry-stage]")!;
    const img = stage.querySelector(`img[src="${photo}"]`)!;
    expect(img.getAttribute("alt")).toBe("");
    expect(img.parentElement!.className).toMatch(/h-\[18rem\].*lg:h-full/);
    expect(stage.contains(screen.getByRole("main"))).toBe(true);
    const band = container.querySelector("[data-entry-band]")!;
    expect(band.compareDocumentPosition(screen.getByRole("main")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the form sits in one card; the footer closes the page", () => {
    render(<EntryFrame world="customer">form</EntryFrame>);
    expect(screen.getByRole("main").querySelector("[data-card]")?.textContent).toContain("form");
    expect(screen.getByRole("contentinfo").textContent).toContain("© Openow 2027");
    expect(screen.getByRole("navigation", { name: "For riders" })).toBeTruthy();
  });

  it("no two-column split on desktop", () => {
    expect(src("features/auth/EntryFrame.tsx")).not.toMatch(/lg:grid-cols-\[minmax/);
  });
});
