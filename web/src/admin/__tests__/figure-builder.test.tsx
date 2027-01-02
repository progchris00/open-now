import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { customValue } from "../desk/Stats";
import { DashboardChoices } from "../settings/DashboardChoices";

let figures: Record<string, unknown>[] = [];
let created: unknown[] = [];
let previews: unknown[] = [];
let deleted: string[] = [];
let patched: unknown[] = [];

beforeEach(() => {
  figures = [{ id: 7, name: "Kalibo sales", panel: "figures", measure: "sales", filters: { area: [1] }, period: "today", compare: "last_week", warn_above: null, warn_below: null }];
  created = [];
  previews = [];
  deleted = [];
  patched = [];
  server.use(
    http.patch(`${API}/api/admin/figures/:id`, async ({ request, params }) => {
      const body = await request.json();
      patched.push({ id: String(params.id), body });
      return HttpResponse.json({ ...figures[0], ...(body as object) });
    }),
    http.get(`${API}/api/admin/preferences/dashboard`, () =>
      HttpResponse.json({ figures: ["orders", "sales"], cash: ["bills_due"] }),
    ),
    http.get(`${API}/api/admin/figures`, () => HttpResponse.json(figures)),
    http.post(`${API}/api/admin/figures`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      created.push(body);
      const row = { id: 8, warn_above: null, warn_below: null, ...body };
      figures = [...figures, row];
      return HttpResponse.json(row, { status: 201 });
    }),
    http.post(`${API}/api/admin/figures/preview`, async ({ request }) => {
      previews.push(await request.json());
      return HttpResponse.json({ value: "8240.00", previous: "7360.00", kind: "money" });
    }),
    http.delete(`${API}/api/admin/figures/:id`, ({ params }) => {
      deleted.push(String(params.id));
      figures = figures.filter((f) => String(f.id) !== String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${API}/api/admin/areas`, () =>
      HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 1, lng: 1, radius_km: "5.00" }]),
    ),
  );
});

const render = () => renderWithQuery(<AdminRoot><DashboardChoices /></AdminRoot>);

describe("custom figure values (UI8-5)", () => {
  it("formats by kind and compares", () => {
    expect(customValue({ value: "8240.00", previous: "7360.00", kind: "money" }, "last_week")).toMatchObject({ text: "₱8,240.00", note: "▲ 12% vs same time last week", tone: "up" });
    expect(customValue({ value: 3, previous: 4, kind: "count" }, "previous")).toMatchObject({ text: "3", note: "▼ 25% vs the period before", tone: "down" });
    expect(customValue({ value: 0.125, previous: null, kind: "percent" }, "none")).toMatchObject({ text: "13%", note: undefined });
    expect(customValue({ value: null, previous: null, kind: "minutes" }, "none").text).toBe("–");
  });
});

describe("figure builder (UI8-5)", () => {
  it("your own figures show in the checklist and can be deleted", async () => {
    const user = userEvent.setup();
    render();
    const list = await screen.findByRole("group", { name: /Dashboard figures/ });
    expect(await within(list).findByRole("checkbox", { name: "Kalibo sales" })).toBeTruthy();
    await user.click(within(list).getByRole("button", { name: "Delete Kalibo sales" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete figure" }));
    await vi.waitFor(() => expect(deleted).toEqual(["7"]));
  });

  it("build one: pieces, a live preview, then save", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "New dashboard figure" }));
    const drawer = screen.getByRole("dialog", { name: "New figure" });
    await user.type(within(drawer).getByLabelText("Name"), "Kalibo online sales");
    await user.selectOptions(within(drawer).getByLabelText("Measure"), "sales");
    await user.click(await within(drawer).findByRole("checkbox", { name: "Kalibo" }));
    await user.selectOptions(within(drawer).getByLabelText("Payment method"), "online");
    await user.selectOptions(within(drawer).getByLabelText("Period"), "this_week");
    await user.selectOptions(within(drawer).getByLabelText("Compare with"), "previous");
    expect(await within(drawer).findByText("₱8,240.00")).toBeTruthy();
    await user.click(within(drawer).getByRole("button", { name: "Save figure" }));
    await vi.waitFor(() =>
      expect(created).toEqual([
        { name: "Kalibo online sales", panel: "figures", measure: "sales", filters: { area: [1], payment_method: "online" }, period: "this_week", compare: "previous", warn_above: null, warn_below: null },
      ]),
    );
    expect(previews.length).toBeGreaterThan(0);
  });

  it("cash builder only offers money measures", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "New cash figure" }));
    const drawer = screen.getByRole("dialog", { name: "New figure" });
    const options = within(within(drawer).getByLabelText("Measure")).getAllByRole("option").map((o) => o.getAttribute("value"));
    expect(options).toEqual(["sales", "cash_with_riders", "bills_collected", "bills_open", "refunds"]);
  });
});

describe("edit and warn levels (UI10-3)", () => {
  it("edit opens the builder filled in and sends only what changed", async () => {
    const user = userEvent.setup();
    render();
    const list = await screen.findByRole("group", { name: /Dashboard figures/ });
    await user.click(await within(list).findByRole("button", { name: "Edit Kalibo sales" }));
    const drawer = screen.getByRole("dialog", { name: "Edit figure" });
    expect((within(drawer).getByLabelText("Name") as HTMLInputElement).value).toBe("Kalibo sales");
    expect((await within(drawer).findByRole("checkbox", { name: "Kalibo" }) as HTMLInputElement).checked).toBe(true);
    await user.selectOptions(within(drawer).getByLabelText("Period"), "this_month");
    await user.click(within(drawer).getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(patched).toEqual([{ id: "7", body: { period: "this_month" } }]));
  });

  it("warn when above or below: sent with the figure, preview turns amber", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "New dashboard figure" }));
    const drawer = screen.getByRole("dialog", { name: "New figure" });
    await user.type(within(drawer).getByLabelText("Name"), "Big sales");
    await user.selectOptions(within(drawer).getByLabelText("Warn when"), "above");
    await user.type(within(drawer).getByLabelText("Warning level"), "5000");
    const preview = await within(drawer).findByText("₱8,240.00");
    expect(preview.className).toContain("text-ad-amber-ink");
    await user.click(within(drawer).getByRole("button", { name: "Save figure" }));
    await vi.waitFor(() => expect(created.at(-1)).toMatchObject({ warn_above: "5000", warn_below: null }));
  });
});
