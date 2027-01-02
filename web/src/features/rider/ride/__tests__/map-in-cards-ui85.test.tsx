import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Finding } from "../Finding";

describe("UI85 Ride: the map inside the cards", () => {
  it("online: the map sits inside the green card, after the chips", () => {
    render(<Finding area="Kalibo" cash="100.00" locationOff={false} online map={<div role="region" aria-label="Map of Kalibo" />} />);
    const card = document.querySelector("[data-finding]") as HTMLElement;
    const map = within(card).getByRole("region", { name: "Map of Kalibo" });
    const chips = within(card).getByRole("list", { name: "While you wait" });
    expect(chips.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("without a map the green card has no empty frame", () => {
    render(<Finding area="Kalibo" cash="100.00" locationOff={false} online />);
    expect(document.querySelector("[data-finding-map]")).toBeNull();
    expect(screen.getByRole("list", { name: "While you wait" })).toBeTruthy();
  });

  it("offline: the map comes after the cash card; desktop is two columns with Today and the dock beside", () => {
    const src = readFileSync(join(__dirname, "..", "RiderRide.tsx"), "utf8");
    expect(src).not.toContain("RideLayout");
    expect(src).not.toContain("m-sheet");
    const offline = src.slice(src.indexOf('id="go-online"'));
    expect(offline.indexOf("data-ride-map")).toBeGreaterThan(0);
    expect(offline.indexOf("data-ride-map")).toBeLessThan(offline.indexOf("<Today"));
    expect(src).toMatch(/lg:grid-cols-\[minmax\(0,1fr\)_22rem\]/);
  });
});

describe("UI85-2 a bigger map on phones", () => {
  it("both map frames are 18rem tall on phones (was 12rem)", () => {
    const ride = readFileSync(join(__dirname, "..", "RiderRide.tsx"), "utf8");
    const finding = readFileSync(join(__dirname, "..", "Finding.tsx"), "utf8");
    for (const src of [ride, finding]) {
      expect(src).toMatch(/empty:hidden h-72 sm:h-80 lg:h-80|h-72[^"]*empty:hidden/);
      expect(src).not.toMatch(/map[^\n]*h-48/);
    }
  });
});
