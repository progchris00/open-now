import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ApprovalsDesk, missingFor, ShopStatusActions, step } from "../approvals/ApprovalsDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/approvals",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const shop = (id: number, status: string, extra = {}) => ({
  id, name: `Shop ${id}`, category: "Food", area: 1, area_name: "Kalibo", barangay: "Poblacion",
  status, owner_mobile: `+63917000000${id}`, has_id_photo: true, created_at: "2026-12-01T08:00:00+08:00", ...extra,
});
const SHOPS = [shop(1, "pending"), shop(2, "pending", { has_id_photo: false }), shop(3, "approved"), shop(4, "paused")];
const RIDERS = [
  { id: 7, name: "Juan", area: 1, area_name: "Kalibo", status: "pending", has_license: true, has_selfie: true, orientation_done: true, mobile: "+639170000007", submitted_at: "2027-01-02T09:30:00+08:00" },
  { id: 8, name: "", area: 1, area_name: "Kalibo", status: "pending", has_license: false, has_selfie: true, orientation_done: false, mobile: "+639170000008" },
];
let posts: { url: string; body: unknown }[] = [];

beforeEach(() => {
  router.replace.mockReset();
  nav.search = "";
  posts = [];
  server.use(
    http.get(`${API}/api/admin/shops`, () => HttpResponse.json(SHOPS)),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json(RIDERS)),
    http.get(`${API}/api/admin/payment-qrs`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops/:id/documents`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops/:id/staff`, () => HttpResponse.json([])),
    http.post(`${API}/api/admin/shops/:id/approve`, ({ params }) => {
      posts.push({ url: `approve-shop-${params.id}`, body: null });
      return HttpResponse.json(shop(Number(params.id), "approved"));
    }),
    http.post(`${API}/api/admin/shops/:id/status`, async ({ params, request }) => {
      posts.push({ url: `status-${params.id}`, body: await request.json() });
      return HttpResponse.json(shop(Number(params.id), "paused"));
    }),
    http.post(`${API}/api/admin/riders/:id/status`, async ({ params, request }) => {
      posts.push({ url: `rider-status-${params.id}`, body: await request.json() });
      return HttpResponse.json({ ...RIDERS[0], status: "disabled" });
    }),
    http.post(`${API}/api/admin/riders/:id/approve`, ({ params }) => {
      posts.push({ url: `approve-rider-${params.id}`, body: null });
      return HttpResponse.json(RIDERS[0]);
    }),
  );
});

function render() {
  return renderWithQuery(
    <AdminRoot>
      <ApprovalsDesk />
    </AdminRoot>,
  );
}

describe("approvals helpers (UI4-5)", () => {
  it("step wraps both ways and starts at the first", () => {
    expect(step(["a", "b", "c"], "c", 1)).toBe("a");
    expect(step(["a", "b", "c"], "a", -1)).toBe("c");
    expect(step(["a", "b"], null, 1)).toBe("a");
    expect(step(["a", "b"], "gone", 1)).toBe("a");
    expect(step([], "a", 1)).toBeNull();
  });

  it("missing rider checks in words", () => {
    expect(missingFor(RIDERS[1] as never)).toEqual(["license photo", "orientation"]);
    expect(missingFor(RIDERS[0] as never)).toEqual([]);
  });
});

describe("approvals (UI4-5)", () => {
  it("queue left, the first one open on the right, counts on the Queue filter (UI16-4)", async () => {
    render();
    const queue = await screen.findByRole("list", { name: "Shops waiting" });
    expect(within(queue).getAllByRole("button").map((b) => b.querySelector("[data-title]")?.textContent)).toEqual(["Shop 1", "Shop 2"]);
    expect(within(queue).getByRole("button", { name: /Shop 1/ }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("heading", { level: 2, name: "Shop 1" })).toBeTruthy();
    const filter = screen.getByRole("radiogroup", { name: "Queue" });
    expect(within(filter).getByRole("radio", { name: /Shops/ }).textContent).toContain("2");
    expect(within(filter).getByRole("radio", { name: /Riders/ }).textContent).toContain("2");
  });

  it("no ID photo: approve is blocked and says why", async () => {
    nav.search = "open=shop-2";
    render();
    expect(await screen.findByText("No ID photo yet. Approving needs one.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Approve shop" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("approve: confirm, one request, toast, then the next one opens", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Approve shop" }));
    const dialog = screen.getByRole("alertdialog", { name: "Approve Shop 1?" });
    await user.dblClick(within(dialog).getByRole("button", { name: "Approve shop" }));
    expect(await screen.findByText("Shop 1 approved")).toBeTruthy();
    expect(posts).toEqual([{ url: "approve-shop-1", body: null }]);
    expect(router.replace).toHaveBeenLastCalledWith("/admin/approvals?open=shop-2", { scroll: false });
  });

  it("pause needs a reason and shows before and after (UI15-6: on the shop's page)", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><ShopStatusActions shop={SHOPS[2] as never} /></AdminRoot>);
    await user.click(await screen.findByRole("button", { name: "Pause" }));
    const dialog = screen.getByRole("alertdialog", { name: "Pause Shop 3?" });
    expect(within(dialog).getByText("Approved")).toBeTruthy();
    expect(within(dialog).getByText("Paused")).toBeTruthy();
    const go = within(dialog).getByRole("button", { name: "Pause shop" }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    await user.click(within(dialog).getByLabelText("Unpaid bill"));
    await user.click(go);
    expect(await screen.findByText("Shop 3: paused")).toBeTruthy();
    expect(posts).toEqual([{ url: "status-3", body: { status: "paused", reason: "Unpaid bill" } }]);
  });

  it("a paused shop can be restored, not paused again", async () => {
    renderWithQuery(<AdminRoot><ShopStatusActions shop={SHOPS[3] as never} /></AdminRoot>);
    expect(await screen.findByRole("button", { name: "Unpause" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  });

  it("no All shops tab any more; old links go to the Shops page (UI15-6)", async () => {
    nav.search = "tab=all&open=shop-3";
    render();
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/admin/shops/3"));
    expect(screen.queryByRole("tab", { name: /All shops/ })).toBeNull();
  });

  it("riders: checklist, blocked until ready, approve when ready", async () => {
    nav.search = "tab=riders&open=rider-8";
    const user = userEvent.setup();
    const { unmount } = render();
    expect(await screen.findByText("Waiting for: license photo, orientation")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Approve rider" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("No license yet.")).toBeTruthy();
    unmount();
    nav.search = "tab=riders&open=rider-7";
    render();
    await user.click(await screen.findByRole("button", { name: "Approve rider" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Approve rider" }));
    expect(await screen.findByText("Juan approved")).toBeTruthy();
    expect(posts).toEqual([{ url: "approve-rider-7", body: null }]);
  });

  it("j and k move through the queue, not while typing", async () => {
    render();
    await screen.findByRole("heading", { level: 2, name: "Shop 1" });
    fireEvent.keyDown(document.body, { key: "j" });
    expect(router.replace).toHaveBeenLastCalledWith("/admin/approvals?open=shop-2", { scroll: false });
    fireEvent.keyDown(document.body, { key: "k" });
    expect(router.replace).toHaveBeenLastCalledWith("/admin/approvals?open=shop-2", { scroll: false });
    router.replace.mockReset();
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "j" });
    expect(router.replace).not.toHaveBeenCalled();
    input.remove();
  });

  it("tabs go through the URL; empty and error states", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("radio", { name: /Payment QRs/ }));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/approvals?tab=qrs", { scroll: false });
  });

  it("nothing waiting, and shops down", async () => {
    server.use(http.get(`${API}/api/admin/shops`, () => HttpResponse.json([shop(3, "approved")])));
    const { unmount } = render();
    expect(await screen.findByText("Nothing is waiting.")).toBeTruthy();
    unmount();
    server.use(http.get(`${API}/api/admin/shops`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByText("Shops could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("reject an applicant (UI5-1)", () => {
  it("a waiting shop: reason and REJECT typed, sent as disabled", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Reject" }));
    const dialog = screen.getByRole("alertdialog", { name: "Reject Shop 1?" });
    const go = within(dialog).getByRole("button", { name: "Reject shop" }) as HTMLButtonElement;
    await user.click(within(dialog).getByLabelText("Duplicate sign-up"));
    expect(go.disabled).toBe(true);
    await user.type(within(dialog).getByLabelText("Type REJECT to confirm"), "REJECT");
    await user.click(go);
    expect(await screen.findByText("Shop 1 rejected")).toBeTruthy();
    expect(posts).toEqual([{ url: "status-1", body: { status: "disabled", reason: "Rejected: Duplicate sign-up" } }]);
  });

  it("a waiting rider can be rejected too", async () => {
    nav.search = "tab=riders&open=rider-7";
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Reject" }));
    const dialog = screen.getByRole("alertdialog", { name: "Reject Juan?" });
    await user.click(within(dialog).getByLabelText("Failed orientation"));
    await user.type(within(dialog).getByLabelText("Type REJECT to confirm"), "REJECT");
    await user.click(within(dialog).getByRole("button", { name: "Reject rider" }));
    expect(await screen.findByText("Juan rejected")).toBeTruthy();
    expect(posts).toEqual([{ url: "rider-status-7", body: { status: "disabled", reason: "Rejected: Failed orientation" } }]);
  });
});

describe("UI87-6: approvals show when a rider submitted", () => {
  it("the rider detail says Submitted with the date", async () => {
    nav.search = "tab=riders&open=rider-7";
    render();
    expect(await screen.findByText("Submitted, Jan 2")).toBeTruthy();
  });
});
