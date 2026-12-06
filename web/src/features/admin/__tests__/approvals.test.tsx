import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminGate } from "../AdminGate";
import { ApprovalsScreen } from "../ApprovalsScreen";


vi.mock("next/navigation", () => ({ usePathname: () => "/admin/approvals" }));

function shop(id: number, status: string, hasPhoto = true) {
  return {
    id,
    name: `Shop ${id}`,
    category: "food",
    area: 1,
    area_name: "Kalibo",
    barangay: "Poblacion",
    street: "Rizal St.",
    landmark: "Near the plaza",
    status,
    uses_own_rider: false,
    owner_mobile: "+639171234567",
    has_id_photo: hasPhoto,
    created_at: "2026-11-30T08:00:00+08:00",
  };
}

let calls: string[] = [];
let statusBodies: unknown[] = [];

beforeEach(() => {
  calls = [];
  statusBodies = [];
  server.use(
    http.get(`${API}/api/admin/shops`, () =>
      HttpResponse.json([shop(1, "pending"), shop(2, "pending", false), shop(3, "approved")]),
    ),
    http.post(`${API}/api/admin/shops/:id/approve`, ({ params }) => {
      calls.push(`approve:${params.id}`);
      return HttpResponse.json(shop(Number(params.id), "approved"));
    }),
    http.post(`${API}/api/admin/shops/:id/status`, async ({ params, request }) => {
      calls.push(`status:${params.id}`);
      statusBodies.push(await request.json());
      return HttpResponse.json(shop(Number(params.id), "paused"));
    }),
  );
});

describe("ApprovalsScreen (A2)", () => {
  it("lists waiting shops with their ID photo", async () => {
    renderWithQuery(<ApprovalsScreen />);

    const waiting = await screen.findByRole("region", { name: "Waiting for approval (2)" });
    const first = within(waiting).getByText("Shop 1").closest("article")!;
    const photo = within(first).getByRole("button", { name: "Open Valid ID of Shop 1" });
    expect(photo.querySelector("img")?.getAttribute("src")).toBe("/api/admin/shops/1/id-photo");
    expect(within(first).getByText("+639171234567")).toBeTruthy();
    const second = within(waiting).getByText("Shop 2").closest("article")!;
    expect(within(second).getByText("No ID photo yet.")).toBeTruthy();
    expect(within(second).getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  it("approves a shop", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ApprovalsScreen />);

    const first = (await screen.findByText("Shop 1")).closest("article")!;
    await user.click(within(first).getByRole("button", { name: "Approve" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Approve shop" }));

    await vi.waitFor(() => expect(calls).toContain("approve:1"));
  });

  it("pauses an approved shop with a reason", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ApprovalsScreen />);

    const approved = (await screen.findByText("Shop 3")).closest("article")!;
    await user.click(within(approved).getByRole("button", { name: "Pause or disable" }));
    const dialog = screen.getByRole("dialog", { name: "Change Shop 3" });
    await user.selectOptions(within(dialog).getByLabelText("New status"), "paused");
    await user.type(within(dialog).getByLabelText("Reason"), "Unpaid bill");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    await vi.waitFor(() =>
      expect(statusBodies).toEqual([{ status: "paused", reason: "Unpaid bill" }]),
    );
  });
});

describe("AdminGate", () => {
  it("keeps non-admins out", async () => {
    server.use(
      http.get(`${API}/api/auth/me`, () =>
        HttpResponse.json({ role: "customer", mobile: "+639171234567", name: "", status: "active" }),
      ),
    );
    renderWithQuery(<AdminGate>{() => <p>Secret</p>}</AdminGate>);

    expect(await screen.findByText("Only Openow admins can open this page.")).toBeTruthy();
    expect(screen.queryByText("Secret")).toBeNull();
  });

  it("lets admins in", async () => {
    server.use(
      http.get(`${API}/api/auth/me`, () =>
        HttpResponse.json({ role: "admin", mobile: "+639171234567", name: "", status: "active" }),
      ),
    );
    renderWithQuery(<AdminGate>{() => <p>Secret</p>}</AdminGate>);

    expect(await screen.findByText("Secret")).toBeTruthy();
  });

  it("asks signed-out people to sign in", async () => {
    server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json({}, { status: 403 })));
    renderWithQuery(<AdminGate>{() => <p>Secret</p>}</AdminGate>);

    expect((await screen.findByRole("link", { name: "Sign in" })).getAttribute("href")).toBe(
      "/sign-in?next=/admin",
    );
  });
});
