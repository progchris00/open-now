import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { RidersDesk } from "../riders/RidersDesk";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/riders",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const rider = (id: number, name: string, extra = {}) => ({
  id, name, mobile: `+6399900000${id}`, status: "approved", online: false, area: 1, area_name: "Kalibo", place: null, place_label: "",
  cash_on_hand: "500.00", created_at: "2026-11-01T00:00:00Z", paused_until: null, city_code: null, province_code: null,
  last_seen_at: null, delivered_today: 0, rating: null, ratings: 0, cash_high: false, not_seen: false, ...extra,
});
let caps: string[];
let calls: { id: string; body: unknown; key: string | null }[];
let settles: { id: string; key: string | null }[];

beforeEach(() => {
  caps = ["operations", "approvals", "money", "messages"];
  calls = [];
  settles = [];
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "admin", admin_access: "full", admin_caps: caps, mfa_verified: true })),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json([rider(1, "Ana"), rider(2, "Ben"), rider(3, "Cy", { status: "disabled" })])),
    http.get(`${API}/api/admin/saved-views`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([])),
    http.post(`${API}/api/admin/riders/:id/status`, async ({ params, request }) => {
      calls.push({ id: String(params.id), body: await request.json(), key: request.headers.get("Idempotency-Key") });
      if (params.id === "3") return HttpResponse.json({ code: "not_approved", detail: "A disabled rider can't be paused. Restore them first." }, { status: 409 });
      return HttpResponse.json(rider(Number(params.id), "x", { status: "paused" }));
    }),
    http.post(`${API}/api/admin/riders/:id/settle`, ({ params, request }) => {
      settles.push({ id: String(params.id), key: request.headers.get("Idempotency-Key") });
      return HttpResponse.json({ sent_to: "+639990000001" });
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><RidersDesk /></AdminRoot>);

async function pick(user: ReturnType<typeof userEvent.setup>, ...names: string[]) {
  await screen.findByRole("table", { name: "Riders" });
  for (const name of names) await user.click(screen.getByRole("checkbox", { name: `Pick ${name}` }));
}

describe("bulk actions on riders (UI37-4)", () => {
  it("offers pause, restore and text to settle, never disable", async () => {
    const user = userEvent.setup();
    render();
    await pick(user, "Ana", "Ben");
    const bar = screen.getByRole("region", { name: "2 picked" });
    expect(within(bar).getByRole("button", { name: "Pause" })).toBeTruthy();
    expect(within(bar).getByRole("button", { name: /^(Unpause|Restore|Unpause or restore)$/ })).toBeTruthy();
    expect(within(bar).getByRole("button", { name: "Text to settle cash" })).toBeTruthy();
    expect(within(bar).queryByRole("button", { name: /Disable/ })).toBeNull();
  });

  it("pauses each rider with one reason and hold, and reports who failed", async () => {
    const user = userEvent.setup();
    render();
    await pick(user, "Ana", "Cy");
    await user.click(within(screen.getByRole("region", { name: "2 picked" })).getByRole("button", { name: "Pause" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Pause 2 riders?" });
    await user.click(within(dialog).getAllByRole("radio")[0]);
    await user.click(within(dialog).getByRole("button", { name: "Pause 2" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    for (const call of calls) {
      expect(call.body).toMatchObject({ status: "paused", hold: "2h" });
      expect(call.key).toMatch(/^bulk-/);
    }
    expect(new Set(calls.map((c) => c.key)).size).toBe(2);
    expect(await screen.findByText(/1 paused, 1 failed/)).toBeTruthy();
    expect(screen.getByText(/Cy: A disabled rider can't be paused/)).toBeTruthy();
    // What failed stays picked, so it can be retried.
    expect(screen.getByRole("region", { name: "1 picked" })).toBeTruthy();
  });

  it("texts each picked rider to settle", async () => {
    const user = userEvent.setup();
    render();
    await pick(user, "Ana", "Ben");
    await user.click(within(screen.getByRole("region", { name: "2 picked" })).getByRole("button", { name: "Text to settle cash" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Text 2 riders to settle cash?" });
    await user.click(within(dialog).getByRole("button", { name: "Send 2 texts" }));
    await waitFor(() => expect(settles.map((s) => s.id).sort()).toEqual(["1", "2"]));
    expect(await screen.findByText(/2 texted/)).toBeTruthy();
  });

  it("shows only the actions the role may do", async () => {
    caps = ["money", "messages"];
    const user = userEvent.setup();
    render();
    await pick(user, "Ana");
    const bar = screen.getByRole("region", { name: "1 picked" });
    expect(within(bar).queryByRole("button", { name: "Pause" })).toBeNull();
    expect(within(bar).getByRole("button", { name: "Text to settle cash" })).toBeTruthy();
  });

  it("has no checkboxes for a role with no bulk action", async () => {
    caps = ["export"];
    render();
    await screen.findByRole("table", { name: "Riders" });
    expect(screen.queryByRole("checkbox", { name: /Pick/ })).toBeNull();
  });
});
