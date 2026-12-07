import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ApprovalsScreen } from "../ApprovalsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/approvals" }));

function shop(id: number, status: string) {
  return {
    id, name: `Shop ${id}`, category: "food", area: 1, area_name: "Kalibo", barangay: "Poblacion",
    street: "Rizal St.", landmark: "Near the plaza", status, uses_own_rider: false,
    owner_mobile: "+639171234567", has_id_photo: true, created_at: "2026-11-30T08:00:00+08:00",
  };
}

function rider(id: number, orientation: boolean) {
  return {
    id, name: `Rider ${id}`, area: 1, area_name: "Kalibo", status: "pending", online: false, cash_on_hand: "0.00",
    has_license: true, has_selfie: true, orientation_done: orientation, orientation_url: "",
    mobile: `+63917000000${id}`, created_at: "2026-11-30T08:00:00+08:00",
  };
}

beforeEach(() => {
  server.use(
    http.get(`${API}/api/admin/shops`, () =>
      HttpResponse.json([shop(1, "pending"), shop(2, "pending"), shop(3, "approved"), shop(4, "paused")]),
    ),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json([rider(5, false), rider(6, true)])),
    http.get(`${API}/api/admin/payment-qrs`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops/:id/documents`, () => HttpResponse.json([])),
  );
});

describe("Approvals (UI3-5)", () => {
  it("has a page header and jump links with counts to each list", async () => {
    renderWithQuery(<ApprovalsScreen />);
    expect(await screen.findByRole("heading", { level: 1, name: "Approvals" })).toBeTruthy();
    const jump = screen.getByRole("navigation", { name: "On this page" });
    const shops = within(jump).getByRole("link", { name: /Shops waiting/ });
    expect(shops.getAttribute("href")).toBe("#shops-waiting");
    expect(within(shops).getByText("2")).toBeTruthy();
    const riders = within(jump).getByRole("link", { name: /Riders waiting/ });
    expect(await within(riders).findByText("2")).toBeTruthy();
    expect(within(jump).getByRole("link", { name: /All shops/ }).getAttribute("href")).toBe("#all-shops");
    expect(document.getElementById("shops-waiting")).toBeTruthy();
    expect(document.getElementById("all-shops")).toBeTruthy();
  });

  it("writes each shop's status in words", async () => {
    renderWithQuery(<ApprovalsScreen />);
    const waiting = (await screen.findByText("Shop 1")).closest("article")!;
    expect(within(waiting).getByText("Waiting")).toBeTruthy();
    expect(within(screen.getByText("Shop 3").closest("article")!).getByText("Approved")).toBeTruthy();
    expect(within(screen.getByText("Shop 4").closest("article")!).getByText("Paused")).toBeTruthy();
  });

  it("the status dialog offers preset reasons", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ApprovalsScreen />);
    const approved = (await screen.findByText("Shop 3")).closest("article")!;
    await user.click(within(approved).getByRole("button", { name: "Pause or disable" }));
    const dialog = screen.getByRole("dialog", { name: "Change Shop 3" });
    await user.click(within(dialog).getByRole("button", { name: "Unpaid bill" }));
    expect((within(dialog).getByLabelText("Reason") as HTMLInputElement).value).toBe("Unpaid bill");
  });

  it("a rider's checklist says what is still missing", async () => {
    renderWithQuery(<ApprovalsScreen />);
    const missing = (await screen.findByRole("heading", { name: "Rider 5" })).closest("article")!;
    const list = within(missing).getByRole("list", { name: "Checklist" });
    expect(within(list).getByText("Orientation not done")).toBeTruthy();
    expect(within(list).getByText("License photo")).toBeTruthy();
    expect(within(missing).getByRole("button", { name: "Approve rider" }).hasAttribute("disabled")).toBe(true);
    expect(within(missing).getByText("Waiting for: orientation")).toBeTruthy();

    const ready = screen.getByRole("heading", { name: "Rider 6" }).closest("article")!;
    expect(within(ready).getByRole("button", { name: "Approve rider" }).hasAttribute("disabled")).toBe(false);
  });
});
