import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AreasDesk } from "../areas/AreasDesk";
import { filterRows, mapLink, ShopsTodayDesk } from "../areas/ShopsTodayDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/shops-today",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const AREAS = [
  { id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00", paused: false, pause_reason: "" },
  { id: 2, name: "Banga", province: "Aklan", lat: 11.64, lng: 122.33, radius_km: "3.00", paused: true, pause_reason: "Power outage" },
];
const ROWS = [
  { id: 1, name: "Kape Kalibo", status: "approved", answer: "usual", reason: "", message: "", is_open: true, lat: 11.7, lng: 122.36, phone: "+639171110000" },
  { id: 2, name: "Inasal Haus", status: "approved", answer: null, reason: "", message: "", is_open: false },
  { id: 3, name: "Bakery", status: "approved", answer: "closed", reason: "Sick", message: "Back tomorrow", is_open: false },
];
let pauses: unknown[] = [];

beforeEach(() => {
  router.replace.mockReset();
  nav.search = "";
  pauses = [];
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)),
    http.get(`${API}/api/admin/shops-today`, ({ request }) =>
      HttpResponse.json(["1", null].includes(new URL(request.url).searchParams.get("area")) ? ROWS : []),
    ),
    http.post(`${API}/api/admin/areas/:id/pause`, async ({ request }) => {
      pauses.push(await request.json());
      return HttpResponse.json({});
    }),
  );
});

function render(ui = <ShopsTodayDesk />) {
  return renderWithQuery(<AdminRoot>{ui}</AdminRoot>);
}

describe("today's shops (UI4-6)", () => {
  it("filters", () => {
    expect(filterRows(ROWS, "silent").map((r) => r.id)).toEqual([2]);
    expect(filterRows(ROWS, "open").map((r) => r.id)).toEqual([1]);
    expect(filterRows(ROWS, "closed").map((r) => r.id)).toEqual([2, 3]);
    expect(filterRows(ROWS, "all")).toHaveLength(3);
  });

  it("opens on the shops that haven't answered (UI15-4: every location)", async () => {
    render();
    const table = await screen.findByRole("table", { name: "Shops today" });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    expect(within(table).getByText("No answer yet").className).toContain("text-ad-amber-ink");
  });

  it("all: the private reason and the message to customers show on hover", async () => {
    nav.search = "show=all";
    render();
    const row = await screen.findByRole("row", { name: "Bakery" });
    expect(row.querySelector("[title]")?.getAttribute("title")).toBe("Private reason: Sick\nMessage: “Back tomorrow”");
  });

  it("location and card go through the URL; the old ?show=open still works", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: /^Filters/ })); // UI26-2: filters open in a popup
    await user.selectOptions(await screen.findByLabelText("Location"), "area:2");
    expect(router.replace).toHaveBeenLastCalledWith("/admin/shops-today?area=2", { scroll: false });
    await user.click(within(screen.getByRole("radiogroup", { name: "Show" })).getByRole("radio", { name: /Open now/ }));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/shops-today?show=open_now", { scroll: false });
  });

  it("pausing needs a reason and shows before and after", async () => {
    nav.search = "area=1";
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Pause Kalibo" }));
    const dialog = screen.getByRole("alertdialog", { name: "Pause ordering in Kalibo?" });
    expect(within(dialog).getByText("Taking orders")).toBeTruthy();
    await user.click(within(dialog).getByLabelText("Typhoon or heavy rain"));
    await user.click(within(dialog).getByRole("button", { name: "Pause ordering" }));
    expect(await screen.findByText("Kalibo: ordering paused")).toBeTruthy();
    expect(pauses).toEqual([{ paused: true, reason: "Typhoon or heavy rain" }]);
  });

  it("a paused area says what customers see, and resumes with a confirm", async () => {
    nav.search = "area=2&show=all";
    const user = userEvent.setup();
    render();
    expect(await screen.findByText("Ordering in Banga is paused. Customers see: “Power outage”")).toBeTruthy();
    expect(await screen.findByText("No shops in this location.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Resume Banga" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Resume ordering" }));
    expect(await screen.findByText("Banga: ordering resumed")).toBeTruthy();
    expect(pauses).toEqual([{ paused: false, reason: "" }]);
  });

  it("areas down: a retry", async () => {
    server.use(http.get(`${API}/api/areas`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByText("Areas could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("areas page in the admin design (UI4-6)", () => {
  it("rows say state and size in words", async () => {
    server.use(
      http.get(`${API}/api/admin/areas`, () =>
        HttpResponse.json([
          { id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00", active: true, paused: false, shops: 1, barangays: ["A", "B"] },
          { id: 2, name: "Banga", province: "Aklan", lat: 11.64, lng: 122.33, radius_km: "3.00", active: false, paused: false, shops: 0, barangays: [] },
        ]),
      ),
    );
    render(<AreasDesk mapConfig={{ styleUrl: "", rasterUrl: "" }} />);
    const kalibo = await screen.findByRole("article", { name: "Kalibo" });
    expect(kalibo.textContent).toContain("5 km radius, 1 shop, 2 barangays");
    expect(within(kalibo).getByText("Working").className).toContain("text-ad-green");
    expect(within(screen.getByRole("article", { name: "Banga" })).getByText("Off").className).toContain("text-ad-red");
    expect(screen.getByRole("heading", { level: 1, name: "Service areas" })).toBeTruthy();
  });
});

describe("map and call (UI5-1)", () => {
  it("call and map links per shop; no number says so", async () => {
    nav.search = "show=all";
    render();
    const row = await screen.findByRole("row", { name: "Kape Kalibo" });
    expect(within(row).getByRole("link", { name: "Call Kape Kalibo" }).getAttribute("href")).toBe("tel:+639171110000");
    expect(within(row).getByRole("link", { name: "Map of Kape Kalibo" }).getAttribute("href")).toBe(
      "https://www.google.com/maps/search/?api=1&query=11.7,122.36",
    );
    expect(within(screen.getByRole("row", { name: "Inasal Haus" })).getByText("No number")).toBeTruthy();
    expect(mapLink({})).toBeNull();
  });
});
