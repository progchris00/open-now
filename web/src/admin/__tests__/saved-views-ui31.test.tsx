import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { SavedViews } from "../ui/SavedViews";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "status=paused&area=1&open=shop-4" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/shops",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

let stored: { name: string; query: string }[] = [];

beforeEach(() => {
  stored = [{ name: "Open ones", query: "status=open" }];
  router.replace.mockReset();
  server.use(
    http.get(`${API}/api/admin/preferences/saved-views/shops`, () => HttpResponse.json(stored)),
    http.put(`${API}/api/admin/preferences/saved-views/shops`, async ({ request }) => {
      stored = (await request.json()) as typeof stored;
      return HttpResponse.json(stored);
    }),
  );
});

describe("saved views (UI31-6)", () => {
  it("lists views; a click applies it", async () => {
    renderWithQuery(<SavedViews page="shops" />);
    await userEvent.click(screen.getByRole("button", { name: /Saved views/ }));
    const panel = await screen.findByRole("dialog", { name: "Saved views" });
    await userEvent.click(await within(panel).findByRole("button", { name: "Open ones" }));
    expect(router.replace).toHaveBeenCalledWith("/admin/shops?status=open", { scroll: false });
  });

  it("saves the current filters (without the open item) and deletes", async () => {
    renderWithQuery(<SavedViews page="shops" />);
    await userEvent.click(screen.getByRole("button", { name: /Saved views/ }));
    const panel = await screen.findByRole("dialog", { name: "Saved views" });
    await within(panel).findByRole("button", { name: "Open ones" });
    await userEvent.type(within(panel).getByLabelText("Name this view"), "Paused in Kalibo");
    await userEvent.click(within(panel).getByRole("button", { name: "Save this view" }));
    await vi.waitFor(() => expect(stored).toContainEqual({ name: "Paused in Kalibo", query: "status=paused&area=1" }));
    await userEvent.click(await within(panel).findByRole("button", { name: "Delete Open ones" }));
    await vi.waitFor(() => expect(stored.map((v) => v.name)).toEqual(["Paused in Kalibo"]));
  });
});
