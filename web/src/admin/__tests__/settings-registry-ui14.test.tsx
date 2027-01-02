import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { SettingsDesk } from "../settings/SettingsDesk";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/settings",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const base = { updated_by: null, updated_at: "2026-12-01T00:00:00Z", locked: "", prefix: "", suffix: "" };
const SETTINGS = [
  { ...base, key: "status_undo_minutes", value: 5, description: "Undo window.", label: "Time to undo a step", group: "orders", subgroup: "Timers", kind: "minutes", suffix: "min", min: 0, max: 15, step: 1, danger: false },
  { ...base, key: "brand_new_fee", value: 10, description: "A new fee.", label: "Brand new fee from the server", group: "orders", subgroup: "Limits", kind: "money", prefix: "₱", min: 0, max: null, step: 0.01, danger: true },
  { ...base, key: "rider_orientation_url", value: "", description: "Video.", label: "Rider orientation video", group: "orders", subgroup: "Timers", kind: "url", min: null, max: null, step: null, danger: false },
];

beforeEach(() => {
  nav.search = "section=orders";
  server.use(http.get(`${API}/api/admin/settings`, () => HttpResponse.json(SETTINGS)));
});

const render = () => renderWithQuery(<AdminRoot><SettingsDesk /></AdminRoot>);

describe("settings are built from the server's registry (UI14-1)", () => {
  it("labels, groups and sub-headings come from the server, even for a key the page never heard of", async () => {
    render();
    expect(await screen.findByText("Brand new fee from the server")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Limits" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Timers" })).toBeTruthy();
  });

  it("a number box with the limits; out of range says so before saving", async () => {
    const user = userEvent.setup();
    render();
    const box = (await screen.findByLabelText("Time to undo a step")) as HTMLInputElement;
    expect([box.type, box.min, box.max, box.step]).toEqual(["number", "0", "15", "1"]);
    await user.clear(box);
    await user.type(box, "20");
    expect(screen.getByText("Between 0 and 15 min.")).toBeTruthy();
    const row = box.closest("li")!;
    expect((within(row).getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("danger comes from the server: a new money setting asks for CHANGE", async () => {
    const user = userEvent.setup();
    render();
    const box = await screen.findByLabelText("Brand new fee from the server");
    await user.clear(box);
    await user.type(box, "12");
    await user.click(within(box.closest("li")!).getByRole("button", { name: "Save" }));
    expect(within(screen.getByRole("alertdialog")).getByText(/CHANGE/)).toBeTruthy();
  });

  it("a URL setting gets a URL box and checks the address", async () => {
    const user = userEvent.setup();
    render();
    const box = (await screen.findByLabelText("Rider orientation video")) as HTMLInputElement;
    expect(box.type).toBe("url");
    await user.type(box, "not a link");
    expect(screen.getByText("Enter a link starting with https://")).toBeTruthy();
  });
});
