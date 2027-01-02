import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SiteFooter } from "@/components/SiteFooter";
import { SITE } from "@/lib/siteInfo";

import { AboutScreen } from "../AboutScreen";
import { ContactScreen } from "../ContactScreen";
import { HelpScreen } from "../HelpScreen";
import { TermsScreen } from "../TermsScreen";

describe("UI102 footer: social, contact, legal", () => {
  it("Facebook, Instagram and TikTok open safely in a new tab", () => {
    render(<SiteFooter />);
    const social = screen.getByRole("list", { name: "Openow on social media" });
    const links = within(social).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([SITE.social.facebook, SITE.social.instagram, SITE.social.tiktok]);
    for (const a of links) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
      expect(a.getAttribute("aria-label")).toMatch(/opens in a new tab/);
    }
  });

  it("email and phone are links; the service area is shown", () => {
    render(<SiteFooter />);
    const contact = screen.getByRole("list", { name: "Contact" });
    expect(within(contact).getByRole("link", { name: SITE.email }).getAttribute("href")).toBe(`mailto:${SITE.email}`);
    expect(within(contact).getByRole("link", { name: SITE.phone }).getAttribute("href")).toMatch(/^tel:\+63\d+$/);
    expect(contact.textContent).toContain(SITE.area);
  });
});

describe("UI102 info pages", () => {
  it("each page has one h1", () => {
    for (const [Screen, title] of [
      [AboutScreen, "About Openow"],
      [HelpScreen, "Help centre"],
      [ContactScreen, "Contact us"],
      [TermsScreen, "Terms of service"],
    ] as const) {
      const { unmount } = render(<Screen />);
      expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([title]);
      unmount();
    }
  });

  it("help answers open in place; terms are numbered with a date", () => {
    const { container, unmount } = render(<HelpScreen />);
    expect(container.querySelectorAll("details").length).toBeGreaterThanOrEqual(8);
    unmount();
    render(<TermsScreen />);
    expect(screen.getByText(/Last updated/)).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBe(12);
  });
});
