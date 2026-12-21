import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ApprovalsDesk } from "../approvals/ApprovalsDesk";
import { ComplaintsDesk } from "../trust/ComplaintsDesk";
import { runBulk } from "../ui/bulk";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/approvals",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const shop = (id: number, extra = {}) => ({
  id, name: `Shop ${id}`, category: "Food", area: 1, area_name: "Kalibo", barangay: "Poblacion",
  status: "pending", owner_mobile: `+63917000000${id}`, has_id_photo: true, created_at: "2026-12-01T08:00:00+08:00", ...extra,
});
const complaint = (id: number) => ({
  id, order: 40 + id, type: "late", details: `late ${id}`, status: "open", shop_name: "Nena's", reporter_mobile: "+639170000001",
  created_at: "2026-12-10T08:00:00+08:00",
});
let approved: number[] = [];
let resolved: { id: number; body: unknown }[] = [];

beforeEach(() => {
  approved = [];
  resolved = [];
  server.use(
    http.get(`${API}/api/admin/shops`, () => HttpResponse.json([shop(1), shop(2), shop(3), shop(4, { has_id_photo: false })])),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/payment-qrs`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops/:id/documents`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops/:id/staff`, () => HttpResponse.json([])),
    http.post(`${API}/api/admin/shops/:id/approve`, ({ params }) => {
      const id = Number(params.id);
      if (id === 2) return HttpResponse.json({ detail: "Owner number is blocked." }, { status: 400 });
      approved.push(id);
      return HttpResponse.json(shop(id, { status: "approved" }));
    }),
    http.get(`${API}/api/admin/complaints`, () => HttpResponse.json([complaint(1), complaint(2)])),
    http.get(`${API}/api/admin/complaints/summary`, () => HttpResponse.json({ open: 2, by_type: {} })),
    http.get(`${API}/api/admin/blocks`, () => HttpResponse.json([])),
    http.post(`${API}/api/admin/complaints/:id/resolve`, async ({ params, request }) => {
      resolved.push({ id: Number(params.id), body: await request.json() });
      return HttpResponse.json({ ...complaint(Number(params.id)), status: "resolved" });
    }),
  );
});

describe("runBulk (UI31-5)", () => {
  it("runs at most 3 at a time and reports each result", async () => {
    let running = 0;
    let peak = 0;
    const result = await runBulk([1, 2, 3, 4, 5, 6], async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      if (n === 4) throw new Error("nope");
    });
    expect(peak).toBeLessThanOrEqual(3);
    expect(result.ok).toEqual([1, 2, 3, 5, 6]);
    expect(result.failed).toEqual([{ item: 4, reason: "nope" }]);
  });
});

describe("bulk approve (UI31-5)", () => {
  it("approves the picked ready shops; a failure stays picked with its reason", async () => {
    renderWithQuery(<AdminRoot><ApprovalsDesk /></AdminRoot>);
    await screen.findAllByText("Shop 1");
    expect(screen.queryByRole("checkbox", { name: "Pick Shop 4" })).toBeNull(); // not ready
    for (const n of [1, 2, 3]) await userEvent.click(screen.getByRole("checkbox", { name: `Pick Shop ${n}` }));
    const bar = screen.getByRole("region", { name: "3 picked" });
    await userEvent.click(within(bar).getByRole("button", { name: "Approve 3" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Approve 3 shops?" });
    expect(within(confirm).getByText(/Shop 1, Shop 2, Shop 3/)).toBeTruthy();
    await userEvent.click(within(confirm).getByRole("button", { name: "Approve 3" }));
    expect(await screen.findByText(/2 approved, 1 failed/)).toBeTruthy();
    expect(screen.getByText(/Shop 2: Owner number is blocked\./)).toBeTruthy();
    expect(approved.sort()).toEqual([1, 3]);
    expect((screen.getByRole("checkbox", { name: "Pick Shop 2" }) as HTMLInputElement).checked).toBe(true);
  });
});

describe("bulk resolve complaints (UI31-5)", () => {
  it("resolves the picked complaints with one note", async () => {
    renderWithQuery(<AdminRoot><ComplaintsDesk /></AdminRoot>);
    await userEvent.click(await screen.findByRole("checkbox", { name: "Pick complaint on order #41" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Pick complaint on order #42" }));
    const bar = screen.getByRole("region", { name: "2 picked" });
    await userEvent.click(within(bar).getByRole("button", { name: "Mark 2 resolved" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Mark 2 complaints resolved?" });
    await userEvent.type(within(confirm).getByLabelText(/Note/), "Talked to the shop");
    await userEvent.click(within(confirm).getByRole("button", { name: "Mark 2 resolved" }));
    await vi.waitFor(() => expect(resolved).toHaveLength(2));
    expect(resolved[0].body).toEqual({ resolution: "Talked to the shop", refund: false });
  });
});
