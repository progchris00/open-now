import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LoadingState } from "@/components/ui/states";
import { ComplaintsScreen } from "@/features/support/ComplaintsScreen";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AppShell } from "../AppShell";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push }),
}));

const ME = { role: "admin", mobile: "+639170000001", name: "Ana Reyes", status: "active", mfa_verified: true, shop_role: null };

beforeEach(() => {
  push.mockReset();
  server.use(
    http.get(`${API}/api/admin/counts`, () =>
      HttpResponse.json({ approvals: 0, needs_rider: 0, complaints: 0, payments: 0, bills_overdue: 0 }),
    ),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ME)),
    http.get(`${API}/api/notifications/unread-count`, () => HttpResponse.json({ unread: 0 })),
  );
});

function shell() {
  return renderWithQuery(
    <AppShell role="admin">
      <label>
        Note
        <input />
      </label>
    </AppShell>,
  );
}

describe("keyboard shortcuts (UI3-11)", () => {
  it("? opens the shortcuts sheet, and the header button does too", async () => {
    const user = userEvent.setup();
    shell();
    await user.keyboard("?");
    const sheet = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(sheet).getByText("Search pages, settings and orders")).toBeTruthy();
    expect(within(sheet).getByText("Go to Orders")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Keyboard shortcuts" }));
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeTruthy();
  });

  it("g then a letter goes to a page", async () => {
    const user = userEvent.setup();
    shell();
    await user.keyboard("go");
    expect(push).toHaveBeenCalledWith("/admin/orders");
    await user.keyboard("gs");
    expect(push).toHaveBeenLastCalledWith("/admin/settings");
  });

  it("does nothing while typing in a field", async () => {
    const user = userEvent.setup();
    shell();
    await user.type(screen.getByLabelText("Note"), "?go");
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("polish (UI3-11)", () => {
  it("the skeleton loading state is a busy status with its label", () => {
    render(<LoadingState skeleton label="Loading orders…" />);
    const status = screen.getByRole("status", { name: "Loading orders…" });
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.querySelectorAll("[data-skeleton]").length).toBeGreaterThan(0);
  });

  it("an empty open-complaints view offers to show all", async () => {
    server.use(
      http.get(`${API}/api/admin/complaints`, () =>
        HttpResponse.json([
          { id: 6, order: 43, type: "late", details: "Two hours late", status: "resolved", resolution: "Refunded", created_at: "2026-12-01T00:00:00Z" },
        ]),
      ),
      http.get(`${API}/api/admin/blocks`, () => HttpResponse.json([])),
    );
    const user = userEvent.setup();
    renderWithQuery(<ComplaintsScreen />);
    await user.click(await screen.findByRole("button", { name: "Show all complaints" }));
    expect(screen.getByText("Two hours late")).toBeTruthy();
  });
});
