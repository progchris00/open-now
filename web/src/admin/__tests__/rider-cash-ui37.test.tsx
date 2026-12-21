import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { RiderPage } from "../riders/RiderPage";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/riders/1",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const RIDER = {
  id: 1, name: "Pedro Santos", mobile: "+639990000001", status: "approved", online: true, area: 1, area_name: "Kalibo", place: null, place_label: "",
  cash_on_hand: "4611.80", cash_alert: "3000.00", created_at: "2026-11-01T00:00:00Z", paused_until: null, city_code: null, province_code: null,
  approved_at: null, location_at: null, lat: null, lng: null, has_license: false, has_selfie: false,
};
const entry = (id: number, what: string, after: object) => ({
  id, who: 9, who_label: "Ana Reyes", who_phone: null, what, target_type: "riders.rider", target_id: "1", target_label: "Pedro Santos",
  before: { status: "approved" }, after, when: "2026-12-18T02:00:00Z",
});
let settle: () => Response;
let asked = 0;

beforeEach(() => {
  asked = 0;
  settle = () => HttpResponse.json({ sent_to: "+639990000001" });
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "admin", admin_access: "finance", admin_caps: ["money", "messages", "export"], mfa_verified: true })),
    http.get(`${API}/api/admin/riders/1`, () => HttpResponse.json(RIDER)),
    http.get(`${API}/api/admin/riders/1/overview`, () => HttpResponse.json({ periods: [], cash_on_hand: "4611.80" })),
    http.get(`${API}/api/admin/preferences/rider-page`, () => HttpResponse.json({ figures: [], periods: [] })),
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      if (q.get("target_type") !== "riders.rider") return HttpResponse.json([]);
      return HttpResponse.json([
        entry(3, "rider.status_changed", { status: "paused", reason: "Late returns", until: null }),
        entry(2, "rider.online", {}),
        entry(1, "rider.approved", { status: "approved" }),
      ]);
    }),
    http.post(`${API}/api/admin/riders/1/settle`, () => {
      asked += 1;
      return settle();
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><RiderPage id={1} /></AdminRoot>);

describe("rider cash and history (UI37-3)", () => {
  it("shows cash against the alert", async () => {
    render();
    const card = await screen.findByRole("region", { name: "Cash on hand" });
    expect(within(card).getByText("₱4,611.80")).toBeTruthy();
    expect(within(card).getByText(/At or over the ₱3,000.00 alert/)).toBeTruthy();
    expect(within(card).getByRole("meter")).toBeTruthy();
  });

  it("texts the rider to settle, after a confirm", async () => {
    const user = userEvent.setup();
    render();
    const card = await screen.findByRole("region", { name: "Cash on hand" });
    await user.click(within(card).getByRole("button", { name: "Text to settle cash" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Text Pedro Santos to settle ₱4,611.80?" });
    await user.click(within(confirm).getByRole("button", { name: "Send text" }));
    expect(await screen.findByText(/Text sent to \+63 999 000 0001/)).toBeTruthy();
    expect(asked).toBe(1);
  });

  it("says when it was asked too recently", async () => {
    settle = () => HttpResponse.json({ code: "too_soon", detail: "Already asked at 9:00 AM. You can ask again after 1:00 PM." }, { status: 429 });
    const user = userEvent.setup();
    render();
    const card = await screen.findByRole("region", { name: "Cash on hand" });
    await user.click(within(card).getByRole("button", { name: "Text to settle cash" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Send text" }));
    expect(await screen.findByText(/You can ask again after 1:00 PM/)).toBeTruthy();
  });

  it("lists status changes only, with who and why", async () => {
    render();
    const history = await screen.findByRole("list", { name: "Status history" });
    const items = within(history).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toMatch(/Paused/);
    expect(items[0].textContent).toMatch(/Ana Reyes/);
    expect(items[0].textContent).toMatch(/Late returns/);
  });
});
