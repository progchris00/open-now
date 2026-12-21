import { render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { RiderPage } from "../riders/RiderPage";
import { ShopPage } from "../shops/ShopPage";
import { ProfileBand } from "../ui/profile-band";

const nav = vi.hoisted(() => ({ search: "", path: "/admin/riders/1" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const RIDER = {
  id: 1, name: "Juan Dela Cruz", status: "approved", online: true, area: 1, area_name: "Kalibo", cash_on_hand: "350.00", mobile: "+639170000001",
  has_license: true, has_selfie: true, orientation_done: true, orientation_url: "", created_at: "2026-11-01T00:00:00Z", paused_until: null,
  place: null, place_label: "Andagaw, Kalibo, Aklan", city_code: "060412000", province_code: "060400000", approved_at: null, location_at: null, lat: null, lng: null,
};
const SHOP = {
  id: 1, name: "Kape Kalibo", status: "approved", category: 1, category_name: "Food", area: 1, area_name: "Kalibo", barangay: "Poblacion", street: "", landmark: "",
  uses_own_rider: false, owner_mobile: "+639170000000", has_id_photo: true, pending_name: "", created_at: "2026-11-01T00:00:00Z",
  place_label: "Poblacion, Kalibo, Aklan", barangay_code: "060412013", city_code: "060412000", province_code: "060400000", description: "", hours: [],
};

beforeEach(() => {
  nav.search = "";
  server.use(
    http.get(`${API}/api/admin/riders/1`, () => HttpResponse.json(RIDER)),
    http.get(`${API}/api/admin/riders/1/overview`, () => HttpResponse.json({ periods: [], offer_acceptance: null, cash_on_hand: "350.00" })),
    http.get(`${API}/api/admin/preferences/rider-page`, () => HttpResponse.json({ figures: [], periods: [] })),
    http.get(`${API}/api/admin/shops/1`, () => HttpResponse.json(SHOP)),
    http.get(`${API}/api/admin/shops/1/overview`, () => HttpResponse.json({ periods: [], acceptance_rate: null, daily: [] })),
    http.get(`${API}/api/admin/preferences/shop-page`, () => HttpResponse.json({ figures: [], periods: [] })),
  );
});

describe("the profile band (UI43-4)", () => {
  it("back link, initials, name, status chips, facts as a list, actions", () => {
    render(
      <ProfileBand
        back={{ href: "/admin/riders", label: "All riders" }}
        name="Juan Dela Cruz"
        chips={<span>Approved</span>}
        facts={[{ label: "Area", value: "Kalibo" }, { label: "Joined", value: "Nov 1, 2026" }]}
        actions={<button type="button">Call</button>}
      />,
    );
    const band = screen.getByRole("banner", { name: "Juan Dela Cruz" });
    expect(band.hasAttribute("data-band")).toBe(true);
    expect(within(band).getByRole("link", { name: /All riders/ }).getAttribute("href")).toBe("/admin/riders");
    expect(within(band).getByRole("heading", { level: 1 }).className).toContain("text-[22px]");
    expect(band.querySelector("[data-initials]")?.textContent).toBe("JD");
    expect(band.querySelector("[data-initials]")?.getAttribute("aria-hidden")).toBe("true");
    const facts = within(band).getByRole("list", { name: "Details" });
    expect(within(facts).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["AreaKalibo", "JoinedNov 1, 2026"]);
    expect(within(band).getByRole("button", { name: "Call" })).toBeTruthy();
    expect(band.textContent).not.toContain("·");
  });

  it("a rider's page opens with the band; tabs stick under the top bar", async () => {
    nav.path = "/admin/riders/1";
    renderWithQuery(<AdminRoot><RiderPage id={1} /></AdminRoot>);
    const band = await screen.findByRole("banner", { name: "Juan Dela Cruz" });
    expect(within(band).getByText("Approved")).toBeTruthy();
    expect(within(band).getByText("Online")).toBeTruthy();
    const facts = within(band).getByRole("list", { name: "Details" });
    expect(facts.textContent).toContain("Kalibo");
    expect(facts.textContent).toContain("Andagaw, Kalibo, Aklan");
    expect(facts.textContent).toContain("Nov 1, 2026");
    expect(within(band).getByRole("link", { name: /Call/ }).getAttribute("href")).toBe("tel:+639170000001");
    expect(band.textContent).not.toContain("·");
    const tabs = screen.getByRole("tablist", { name: "Rider" });
    expect(tabs.parentElement!.className).toContain("sticky");
    expect(tabs.parentElement!.className).toContain("top-14");
  });

  it("a shop's page opens with the band: type, place and owner's number", async () => {
    nav.path = "/admin/shops/1";
    renderWithQuery(<AdminRoot><ShopPage id={1} /></AdminRoot>);
    const band = await screen.findByRole("banner", { name: "Kape Kalibo" });
    const facts = within(band).getByRole("list", { name: "Details" });
    expect(facts.textContent).toContain("Food");
    expect(facts.textContent).toContain("Poblacion, Kalibo, Aklan");
    expect(facts.textContent).toContain("+63 917 000 0000");
    expect(band.textContent).not.toContain("·");
    expect(screen.getByRole("tablist", { name: "Shop" }).parentElement!.className).toContain("top-14");
  });
});
