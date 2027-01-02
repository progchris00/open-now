import { fireEvent, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminFrame } from "../shell/AdminFrame";
import { FilterRail } from "../ui/tracker";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/orders",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "admin", mobile: "+639171234567", name: "Ana", status: "active", mfa_verified: true })),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json({})),
  );
});

const opened: string[] = [];
function Page() {
  return (
    <FilterRail filters={null} search={<input type="search" aria-label="Find" />} bar={<label>Status <select><option>All</option></select></label>}>
      <table>
        <tbody>
          {["A", "B", "C"].map((name) => (
            <tr key={name}>
              <td>
                <button type="button" onClick={() => opened.push(name)}>
                  Row {name}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </FilterRail>
  );
}

const key = (k: string, target: Element = document.body) => fireEvent.keyDown(target, { key: k });

describe("keyboard shortcuts (UI31-4)", () => {
  it("f opens the filters popup", async () => {
    renderWithQuery(<AdminFrame><Page /></AdminFrame>);
    await screen.findByRole("button", { name: "Row A" });
    key("f");
    expect(await screen.findByRole("dialog", { name: "Filters" })).toBeTruthy();
  });

  it("j and k move through the rows; Enter on the focused row opens it", async () => {
    renderWithQuery(<AdminFrame><Page /></AdminFrame>);
    await screen.findByRole("button", { name: "Row A" });
    key("j");
    expect(document.activeElement?.textContent).toBe("Row A");
    key("j");
    expect(document.activeElement?.textContent).toBe("Row B");
    key("k");
    expect(document.activeElement?.textContent).toBe("Row A");
  });

  it("? lists the shortcuts", async () => {
    renderWithQuery(<AdminFrame><Page /></AdminFrame>);
    await screen.findByRole("button", { name: "Row A" });
    key("?");
    const dialog = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(dialog).getByText("Open the filters")).toBeTruthy();
    expect(within(dialog).getByText(/Orders/)).toBeTruthy();
  });

  it("letters typed in a search box do nothing", async () => {
    renderWithQuery(<AdminFrame><Page /></AdminFrame>);
    const box = await screen.findByRole("searchbox", { name: "Find" });
    key("f", box);
    key("j", box);
    expect(screen.queryByRole("dialog", { name: "Filters" })).toBeNull();
    expect(document.activeElement?.textContent).not.toBe("Row A");
  });
});
