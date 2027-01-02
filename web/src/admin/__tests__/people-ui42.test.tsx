import { render as plain, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ApprovalsDesk } from "../approvals/ApprovalsDesk";
import { Table } from "../ui/table";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/approvals",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(Date.now());
const SHOPS = [
  { id: 1, name: "Shop 1", category: "Food", area: 1, area_name: "Kalibo", barangay: "Poblacion", status: "pending", owner_mobile: "+639170000001", has_id_photo: true, created_at: "2026-12-01T08:00:00+08:00" },
];
const AUDIT = [
  { id: 5, what: "shop.approved", target_type: "shop", target_id: "9", target_label: "Kape Kalibo", who_label: "Ana", when: `${today}T10:42:00+08:00` },
  { id: 4, what: "rider.approved", target_type: "rider", target_id: "3", target_label: "Juan Cruz", who_label: "Ben", when: `${today}T09:05:00+08:00` },
];
let auditQueries: URLSearchParams[] = [];

function serve(audit: object[] = AUDIT) {
  server.use(
    http.get(`${API}/api/admin/shops`, () => HttpResponse.json(SHOPS)),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/payment-qrs`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops/:id/documents`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops/:id/staff`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      auditQueries.push(new URL(request.url).searchParams);
      return HttpResponse.json(audit);
    }),
  );
}

const render = () => renderWithQuery(<AdminRoot><ApprovalsDesk /></AdminRoot>);

beforeEach(() => {
  nav.search = "";
  auditQueries = [];
  localStorage.clear();
});

describe("approvals say who decided and when (UI42-3)", () => {
  it("Approved recently: what, by whom, when, from the audit log", async () => {
    serve();
    render();
    const open = await screen.findByRole("button", { name: "Approved recently" });
    expect(open.closest("header")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Approved recently" })).toBeNull();
    await userEvent.setup().click(open);
    const recent = await screen.findByRole("dialog", { name: "Approved recently" });
    const items = await within(recent).findAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Kape Kalibo approved by Ana, 10:42 AM", "Juan Cruz approved by Ben, 9:05 AM"]);
    expect(auditQueries.some((q) => q.get("what") === "shop.approved,rider.approved")).toBe(true);
  });

  it("nothing approved yet: says so", async () => {
    serve([]);
    render();
    await userEvent.setup().click(await screen.findByRole("button", { name: "Approved recently" }));
    const recent = await screen.findByRole("dialog", { name: "Approved recently" });
    expect(await within(recent).findByText("Nothing approved yet.")).toBeTruthy();
  });

  // UI19-3 stays: no "recorded in the audit log" note; the effect is said, the history is the list above.
  it("the approve confirm says the effect, with no audit-log note", async () => {
    serve();
    nav.search = "tab=shops&open=shop-1";
    render();
    await userEvent.click(await screen.findByRole("button", { name: "Approve shop" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Approve Shop 1?" });
    expect(dialog.textContent).toContain("The shop goes live for customers in its area.");
    expect(dialog.textContent).not.toMatch(/audit log/i);
  });
});

type Row = { id: number; status: string };
const table = (rows: Row[]) => (
  <Table<Row>
    caption="Things"
    rows={rows}
    columns={[{ key: "id", header: "Id", cell: (r) => `#${r.id}` }]}
    rowKey={(r) => r.id}
    rowLabel={(r) => `Thing ${r.id}`}
    rowVersion={(r) => r.status}
    empty="None"
  />
);

describe("live highlight with rows rebuilt every render (UI42-3 riders, shops)", () => {
  it("a new array with the same rows marks nothing", () => {
    const view = plain(table([{ id: 1, status: "online" }]));
    view.rerender(table([{ id: 1, status: "online" }]));
    view.rerender(table([{ id: 1, status: "online" }]));
    expect(screen.getByRole("row", { name: "Thing 1" }).getAttribute("data-updated")).toBeNull();
    view.rerender(table([{ id: 1, status: "offline" }]));
    expect(screen.getByRole("row", { name: "Thing 1" }).getAttribute("data-updated")).toBe("true");
  });
});
