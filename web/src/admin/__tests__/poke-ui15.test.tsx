import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ShopsTodayDesk } from "../areas/ShopsTodayDesk";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/shops-today",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

const base = { status: "approved", reason: "", message: "", is_open: false, area_id: 1, area_name: "Kalibo", category: "Food", barangay: "Poblacion", city: "Kalibo", province: "Aklan", hours_today: "8:00 AM – 5:00 PM", checked_in_at: null, last_7: [], phone: "+639170000000", lat: 1, lng: 1, pokes_today: 0 };
const rows = [
  { ...base, id: 1, name: "Kape", answer: null, last_poke_at: null },
  { ...base, id: 2, name: "Inasal", answer: null, last_poke_at: new Date(Date.now() - 6 * 60_000).toISOString(), pokes_today: 1 },
];
let poked: string[] = [];
let pokedAll: unknown[] = [];

beforeEach(() => {
  poked = [];
  pokedAll = [];
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops-today`, () => HttpResponse.json(rows)),
    http.get(`${API}/api/admin/preferences/shops-today`, () =>
      HttpResponse.json({ cards: ["no_answer", "all"], columns: [{ key: "shop" }, { key: "checkin" }, { key: "poke" }], filters: [] }),
    ),
    http.post(`${API}/api/admin/shops/:id/poke`, ({ params }) => {
      poked.push(String(params.id));
      return HttpResponse.json({ poked_at: new Date().toISOString(), next_at: new Date(Date.now() + 15 * 60_000).toISOString() }, { status: 201 });
    }),
    http.post(`${API}/api/admin/shops/poke`, async ({ request }) => {
      pokedAll.push(await request.json());
      return HttpResponse.json({ poked: [1], skipped: 1 });
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><ShopsTodayDesk /></AdminRoot>);

describe("poke a shop that hasn't checked in (UI15-5)", () => {
  it("a bell per silent shop asks first, then pokes", async () => {
    const user = userEvent.setup();
    render();
    const row = await screen.findByRole("row", { name: "Kape" });
    await user.click(within(row).getByRole("button", { name: "Poke Kape to check in" }));
    const dialog = screen.getByRole("alertdialog", { name: "Poke Kape to check in?" });
    await user.click(within(dialog).getByRole("button", { name: "Poke" }));
    await vi.waitFor(() => expect(poked).toEqual(["1"]));
    expect(await screen.findByText("Kape was poked.")).toBeTruthy();
  });

  it("a shop poked recently says when, and can't be poked again yet", async () => {
    render();
    const row = await screen.findByRole("row", { name: "Inasal" });
    const bell = within(row).getByRole("button", { name: /Poke Inasal/ }) as HTMLButtonElement;
    expect(bell.disabled).toBe(true);
    expect(row.textContent).toContain("Poked 6 min ago");
  });

  it("Poke all asks with a count and sends the shops that haven't answered", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Poke all 2 shops that haven't answered" }));
    await user.click(within(screen.getByRole("alertdialog", { name: "Poke 2 shops to check in?" })).getByRole("button", { name: "Poke all" }));
    await vi.waitFor(() => expect(pokedAll).toEqual([{ ids: [1, 2] }]));
  });
});
