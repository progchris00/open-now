import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ApprovalsDesk } from "../approvals/ApprovalsDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/approvals",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const SHOPS = [
  { id: 1, name: "Old Shop", category: "food", area: 1, area_name: "Kalibo", barangay: "Poblacion", status: "pending", owner_mobile: "+639170000001", has_id_photo: true, created_at: days(3) },
  { id: 2, name: "New Shop", category: "food", area: 1, area_name: "Kalibo", barangay: "Poblacion", status: "pending", owner_mobile: "+639170000002", has_id_photo: false, created_at: days(0) },
];
let sent: unknown[] = [];

beforeEach(() => {
  nav.search = "";
  sent = [];
  server.use(
    http.get(`${API}/api/admin/shops`, () => HttpResponse.json(SHOPS)),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/payment-qrs`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/payment-qrs/pending`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops/:id/documents`, () => HttpResponse.json({ documents: [], required: [] })),
    http.get(`${API}/api/admin/settings`, () => HttpResponse.json([{ key: "approval_target_days", value: 1, description: "" }])),
    http.get(`${API}/api/admin/inbox/threads/for`, () => HttpResponse.json({ id: 7, party_kind: "shop", party_id: 2, party_name: "New Shop", last_message: "", last_at: null, unread: 0, read_only: false })),
    http.post(`${API}/api/admin/inbox/threads/7/messages`, async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json({ id: 1, side: "admin", author: "You, Openow", body: "x", created_at: new Date().toISOString() }, { status: 201 });
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><ApprovalsDesk /></AdminRoot>);

describe("Approvals, organised (UI16-4)", () => {
  it("a summary on top: waiting counts and the oldest wait against the target", async () => {
    render();
    const summary = await screen.findByRole("group", { name: "Waiting at a glance" });
    expect(within(summary).queryAllByRole("button")).toHaveLength(0);
    await vi.waitFor(() => expect(summary.textContent).toContain("3 days"));
    expect(summary.textContent).toContain("target 1 day");
  });

  it("queue rows show how long each waited; past the target is amber", async () => {
    render();
    const queue = await screen.findByRole("list", { name: "Shops waiting" });
    const old = within(queue).getByRole("button", { name: /Old Shop/ });
    expect(old.querySelector("[data-age]")?.textContent).toBe("3 days");
    expect(old.querySelector("[data-age]")?.getAttribute("data-late")).toBe("true");
    expect(within(queue).getByRole("button", { name: /New Shop/ }).textContent).toContain("missing 1");
  });

  it("the checklist explains why Approve is off; the decision bar sticks", async () => {
    nav.search = "open=shop-2";
    render();
    const list = await screen.findByRole("list", { name: "Checklist" });
    expect(within(list).getByText(/ID photo/).closest("li")?.textContent).toContain("missing");
    const bar = screen.getByRole("region", { name: "Decision" });
    expect((within(bar).getByRole("button", { name: "Approve shop" }) as HTMLButtonElement).disabled).toBe(true);
    expect(bar.textContent).toContain("Needs: ID photo");
  });

  it("Ask for more sends a message to the shop", async () => {
    nav.search = "open=shop-2";
    const user = userEvent.setup();
    render();
    const bar = await screen.findByRole("region", { name: "Decision" });
    await user.click(within(bar).getByRole("button", { name: "Ask for more" }));
    const dialog = screen.getByRole("alertdialog", { name: "Ask New Shop for more?" });
    await user.click(within(dialog).getByLabelText("Please upload a clear photo of a valid ID."));
    await user.click(within(dialog).getByRole("button", { name: "Send message" }));
    await vi.waitFor(() => expect(sent).toEqual([{ body: "Please upload a clear photo of a valid ID." }]));
  });
});
