import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Select } from "@/components/ui/field";
import { renderWithQuery } from "@/test/render";

import { AppShell } from "../AppShell";

const pathname = "/merchant/hours";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

describe("UI44-5 shop phone bar and drop-downs", () => {
  it("the phone bar holds four places and More, so it never scrolls sideways", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <AppShell role="merchant">
        <p>Page</p>
      </AppShell>,
    );
    const bar = screen.getByRole("navigation", { name: "Main (phone)" });
    expect(within(bar).getAllByRole("link").map((l) => l.textContent)).toEqual(["Orders", "Chat", "Products", "Profile"]);
    expect(bar.className).not.toMatch(/overflow-x-auto/);
    const more = within(bar).getByRole("button", { name: "More" });
    // The current page sits behind More, so More shows as current.
    expect(more.getAttribute("data-current")).toBe("true");
    await user.click(more);
    const sheet = screen.getByRole("dialog", { name: "More" });
    expect(within(sheet).getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Balik Suki",
      "Check-in",
      "Store hours",
      "Monthly bill",
      "Records",
      "Settings",
    ]);
    expect(within(sheet).getByRole("link", { name: "Store hours" }).getAttribute("aria-current")).toBe("page");
  });

  it("a drop-down draws its own arrow 12 px in from the edge", () => {
    render(
      <Select aria-label="Area">
        <option>Kalibo</option>
      </Select>,
    );
    const select = screen.getByRole("combobox", { name: "Area" });
    expect(select.className).toMatch(/appearance-none/);
    expect(select.className).toMatch(/\bselect-chevron\b/);
  });
});
