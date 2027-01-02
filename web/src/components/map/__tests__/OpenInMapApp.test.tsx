import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mapLink, OpenInMapApp } from "../OpenInMapApp";


const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";

afterEach(() => {
  vi.unstubAllGlobals();
});

function as(userAgent: string) {
  vi.stubGlobal("navigator", { ...navigator, userAgent });
}

describe("OpenInMapApp (S4-06.1)", () => {
  it("builds_geo_link_on_mobile", () => {
    as(ANDROID);
    render(<OpenInMapApp lat={11.7} lng={122.36} label="Lola's Kitchen" />);

    const link = screen.getByRole("link", { name: "Open in map app" });
    expect(link.getAttribute("href")).toBe("geo:11.7,122.36?q=11.7,122.36(Lola's%20Kitchen)");
    expect(link.getAttribute("target")).toBeNull();
  });

  it("builds_osm_link_on_desktop", () => {
    as(DESKTOP);
    render(<OpenInMapApp lat={11.7} lng={122.36} label="Lola's Kitchen" />);

    const link = screen.getByRole("link", { name: "Open in map app" });
    expect(link.getAttribute("href")).toBe(
      "https://www.openstreetmap.org/?mlat=11.7&mlon=122.36#map=18/11.7/122.36",
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer");
  });

  it("opens Apple Maps on an iPhone, where geo links do nothing", () => {
    expect(mapLink(11.7, 122.36, "Juan", IPHONE)).toBe(
      "https://maps.apple.com/?ll=11.7,122.36&q=Juan",
    );
  });

  it("says when there is no point to open", () => {
    render(<OpenInMapApp lat={null} lng={null} label="Juan" />);

    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("No map pin. Use the address and landmark.")).toBeTruthy();
  });
});
