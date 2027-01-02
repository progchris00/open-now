import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { complaintKey, ComplaintsDesk, validMobile } from "../trust/ComplaintsDesk";
import { ReviewsDesk } from "../trust/ReviewsDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ pathname: "/admin/complaints", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const COMPLAINTS = [
  { id: 5, order: 41, type: "missing_item", details: "No rice in the bag.", status: "open", resolution: "", created_at: "2026-12-07T02:00:00Z" },
  { id: 6, order: 42, type: "late", details: "An hour late.", status: "resolved", resolution: "Apologised and gave a voucher.", created_at: "2026-12-06T02:00:00Z" },
];
const BLOCKS = [
  { id: 1, mobile: "+639170000009", reason: "Fake orders", active: true, created_at: "2026-12-01T02:00:00Z" },
  { id: 2, mobile: "+639170000010", reason: "Abuse", active: false, created_at: "2026-11-01T02:00:00Z" },
];
const REVIEW = (id: number, hidden = false) => ({
  id, order_id: 40 + id, shop_name: "Kape Kalibo", name: "Lea R.", shop_rating: 4, rider_rating: 5, comment: "Masarap!",
  shop_reply: id === 1 ? "Salamat po!" : "", hidden, hidden_reason: hidden ? "Spam" : "", created_at: "2026-12-05T02:00:00Z",
});
let posts: { url: string; body: unknown }[] = [];

beforeEach(() => {
  router.replace.mockReset();
  nav.pathname = "/admin/complaints";
  nav.search = "";
  posts = [];
  server.use(
    http.get(`${API}/api/admin/complaints`, () => HttpResponse.json(COMPLAINTS)),
    http.post(`${API}/api/admin/complaints/:id/resolve`, async ({ params, request }) => {
      posts.push({ url: `resolve-${params.id}`, body: await request.json() });
      return HttpResponse.json({});
    }),
    http.get(`${API}/api/admin/blocks`, () => HttpResponse.json(BLOCKS)),
    http.post(`${API}/api/admin/blocks`, async ({ request }) => {
      posts.push({ url: "block", body: await request.json() });
      return HttpResponse.json({ id: 3, active: true, created_at: "2026-12-08T02:00:00Z" }, { status: 201 });
    }),
    http.post(`${API}/api/admin/blocks/:id/unblock`, ({ params }) => {
      posts.push({ url: `unblock-${params.id}`, body: null });
      return HttpResponse.json({});
    }),
    http.get(`${API}/api/admin/reviews`, ({ request }) => {
      const hidden = new URL(request.url).searchParams.get("show") === "hidden";
      return HttpResponse.json({ results: hidden ? [REVIEW(2, true)] : [REVIEW(1)], next_page: null, count: 1 });
    }),
    http.get(`${API}/api/admin/reviews/summary`, () =>
      HttpResponse.json({ shop_average: 4, rider_average: null, week: 1, low: 0, hidden: 1, no_reply: 1, all: 1, by_stars: { "1": 0, "2": 0, "3": 0, "4": 1, "5": 0 } }),
    ),
    http.get(`${API}/api/admin/complaints/summary`, () =>
      HttpResponse.json({ open: 1, older_than_day: 0, resolved_week: 0, resolved: 0, all: 1, blocked: 0, avg_resolve_hours: null, by_type: {} }),
    ),
    http.post(`${API}/api/admin/reviews/:id/hide`, async ({ params, request }) => {
      posts.push({ url: `hide-${params.id}`, body: await request.json() });
      return HttpResponse.json({});
    }),
  );
});

function render(ui: React.ReactNode) {
  return renderWithQuery(<AdminRoot>{ui}</AdminRoot>);
}

describe("trust helpers (UI4-8)", () => {
  it("keys and mobile numbers", () => {
    expect(complaintKey("complaint-5")).toBe(5);
    expect(complaintKey("order-5")).toBeNull();
    expect(validMobile("09171234567")).toBe(true);
    expect(validMobile("+63 917 123 4567")).toBe(true);
    expect(validMobile("0917123456")).toBe(false);
    expect(validMobile("hello")).toBe(false);
  });
});

describe("complaints (UI4-8)", () => {
  it("open first with a count; a row opens through the URL", async () => {
    const user = userEvent.setup();
    render(<ComplaintsDesk />);
    const table = await screen.findByRole("table", { name: "Complaints" });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    // UI23-1: a Show list (counts come from the summary).
    expect(screen.getByRole("radio", { name: /^Open/ }).getAttribute("aria-checked")).toBe("true");
    await user.click(within(table).getByRole("button", { name: "Something was missing" }));
    expect(router.replace).toHaveBeenCalledWith("/admin/complaints?open=complaint-5", { scroll: false });
  });

  it("resolve: words required, the refund flag, a confirm, one request", async () => {
    nav.search = "open=complaint-5";
    const user = userEvent.setup();
    render(<ComplaintsDesk />);
    const drawer = await screen.findByRole("dialog", { name: "Something was missing" });
    expect(within(drawer).getByText("No rice in the bag.")).toBeTruthy();
    const go = within(drawer).getByRole("button", { name: "Resolve complaint" }) as HTMLButtonElement;
    await user.type(within(drawer).getByLabelText("Resolution"), "Ok");
    expect(go.disabled).toBe(true);
    await user.type(within(drawer).getByLabelText("Resolution"), " - refunded ₱50 for the rice");
    await user.click(within(drawer).getByLabelText(/The customer was refunded/));
    await user.click(go);
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Resolved, refunded")).toBeTruthy();
    expect(within(dialog).getByText(/Balik Suki points are taken back/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Resolve complaint" }));
    expect(await screen.findByText("Complaint on order #41 resolved")).toBeTruthy();
    expect(posts).toEqual([{ url: "resolve-5", body: { resolution: "Ok - refunded ₱50 for the rice", refund: true } }]);
  });

  it("a resolved complaint shows its resolution", async () => {
    nav.search = "tab=resolved&open=complaint-6";
    render(<ComplaintsDesk />);
    const drawer = await screen.findByRole("dialog", { name: "Late delivery" });
    expect(within(drawer).getByText("Apologised and gave a voucher.")).toBeTruthy();
    expect(within(drawer).queryByLabelText("Resolution")).toBeNull();
  });

  it("blocks: number checked, a confirm, then unblock with a confirm", async () => {
    nav.search = "tab=blocks";
    const user = userEvent.setup();
    render(<ComplaintsDesk />);
    const table = await screen.findByRole("table", { name: "Blocked numbers" });
    expect(within(table).getByText("Unblocked")).toBeTruthy();
    await user.type(screen.getByLabelText("Mobile number"), "12345");
    expect(screen.getByText("A mobile number like 09171234567.")).toBeTruthy();
    await user.clear(screen.getByLabelText("Mobile number"));
    await user.type(screen.getByLabelText("Mobile number"), "09175556666");
    await user.type(screen.getByLabelText("Why"), "Prank orders");
    await user.click(screen.getByRole("button", { name: "Block number" }));
    await user.click(within(screen.getByRole("alertdialog", { name: "Block 09175556666?" })).getByRole("button", { name: "Block number" }));
    expect(await screen.findByText("09175556666 blocked")).toBeTruthy();
    await user.click(within(table).getByRole("button", { name: "Unblock" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Unblock" }));
    expect(await screen.findByText("+639170000009 unblocked")).toBeTruthy();
    expect(posts).toEqual([
      { url: "block", body: { mobile: "09175556666", reason: "Prank orders" } },
      { url: "unblock-1", body: null },
    ]);
  });

  it("complaints down: a retry", async () => {
    server.use(http.get(`${API}/api/admin/complaints`, () => HttpResponse.json({}, { status: 500 })));
    render(<ComplaintsDesk />);
    expect(await screen.findByText("Complaints could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("reviews (UI4-8)", () => {
  beforeEach(() => {
    nav.pathname = "/admin/reviews";
  });

  it("stars are spoken, the shop's reply shows, hiding needs a reason", async () => {
    const user = userEvent.setup();
    render(<ReviewsDesk />);
    const table = await screen.findByRole("table", { name: "Reviews" });
    expect(within(table).getByLabelText("Shop 4 of 5")).toBeTruthy();
    expect(within(table).getByText("Rider 5 of 5")).toBeTruthy();
    expect(within(table).getByText("Shop replied: Salamat po!")).toBeTruthy();
    await user.click(within(table).getByRole("button", { name: "Hide" }));
    const dialog = screen.getByRole("alertdialog", { name: "Hide Lea R.'s review of Kape Kalibo?" });
    const go = within(dialog).getByRole("button", { name: "Hide review" }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    await user.click(within(dialog).getByLabelText("Spam"));
    await user.click(go);
    expect(await screen.findByText("Review hidden")).toBeTruthy();
    expect(posts).toEqual([{ url: "hide-1", body: { reason: "Spam" } }]);
  });

  it("hidden tab through the URL, with the reason", async () => {
    nav.search = "show=hidden";
    const user = userEvent.setup();
    render(<ReviewsDesk />);
    const table = await screen.findByRole("table", { name: "Hidden reviews" });
    expect(within(table).getByText("Hidden: Spam")).toBeTruthy();
    expect(within(table).queryByRole("button", { name: "Hide" })).toBeNull();
    // UI23-2: a Show list; "All shown" clears the param.
    await user.click(screen.getByRole("radio", { name: /All shown/ }));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/reviews?", { scroll: false });
  });
});
