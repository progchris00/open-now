import { readFileSync } from "node:fs";
import { join } from "node:path";

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { AdminRoot, THEME_KEY, useAdminTheme } from "../AdminRoot";
import { ADMIN_TOKENS, contrast, CONTRAST_PAIRS } from "../tokens";
import { Badge } from "../ui/badge";
import { Button, IconButton } from "../ui/button";
import { type AdminConfirmResult, useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input } from "../ui/field";
import { MapFrame } from "../ui/map-frame";
import { Money } from "../ui/money";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { Tabs } from "../ui/tabs";
import { TOAST_MS, useToast } from "../ui/toast";

const globals = readFileSync(join(__dirname, "..", "..", "app", "globals.css"), "utf8");
// The admin block in the one stylesheet.
const css = globals.slice(
  globals.indexOf("===== UI4 admin console: start"),
  globals.indexOf("/* ===== UI4 admin console: end"),
).replace(/^[^\n]*\n/, "");

describe("tokens (UI4-0)", () => {
  it("globals.css repeats tokens.ts exactly, for both themes", () => {
    const [light, dark] = css.split('[data-admin][data-theme="dark"]');
    for (const [name, value] of Object.entries(ADMIN_TOKENS.light)) {
      expect(light).toContain(`--ad-${name}: ${value};`);
    }
    for (const [name, value] of Object.entries(ADMIN_TOKENS.dark)) {
      expect(dark).toContain(`--ad-${name}: ${value};`);
    }
  });

  it.each(["light", "dark"] as const)("every text pair reaches AA in %s", (theme) => {
    const values = ADMIN_TOKENS[theme];
    const failing = CONTRAST_PAIRS.filter(([text, bg, min]) => contrast(values[text], values[bg]) < min).map(
      ([text, bg, min]) => `${text} on ${bg}: ${contrast(values[text], values[bg]).toFixed(2)} < ${min}`,
    );
    expect(failing).toEqual([]);
  });

  it("stays inside [data-admin]: no admin value leaks to other roles", () => {
    const selectors = css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("}")
      .map((block) => block.split("{")[0].trim())
      .filter((selector) => selector && !selector.startsWith("@") && !/^(from|to|\d+%)$/.test(selector));
    const outside = selectors.filter(
      (selector) => !selector.split(",").every((part) => part.trim().startsWith("[data-admin]")),
    );
    expect(outside).toEqual([]);
    // The utilities only point at the scoped variables.
    expect(globals).toContain("--color-ad-surface: var(--ad-surface);");
    const outsideBlock = globals.replace(css, "");
    expect(outsideBlock).not.toMatch(/--ad-[a-z-]+:\s*#/);
  });
});

describe("primitives (UI4-0)", () => {
  it("icon buttons say what they do; buttons default to type=button", () => {
    render(
      <>
        <IconButton label="Close">x</IconButton>
        <Button>Assign rider</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Assign rider" }).getAttribute("type")).toBe("button");
  });

  it("a field links its label, hint and error", () => {
    render(
      <Field label="Radius" hint="In km" error="Between 1 and 30 km.">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Radius");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const described = input.getAttribute("aria-describedby")!.split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual(["In km", "Between 1 and 30 km."]);
  });

  it("money uses tabular figures, a dash when empty, red when negative", () => {
    const { container } = render(
      <>
        <Money value="1450" />
        <Money value={null} />
        <Money value="-20" />
      </>,
    );
    const spans = container.querySelectorAll("span");
    expect(spans[0].textContent).toBe("₱1,450.00");
    expect(spans[0].className).toContain("ad-num");
    expect(spans[1].textContent).toBe("–");
    expect(spans[2].className).toContain("text-ad-red");
  });

  it("badges, skeleton, empty and error states", async () => {
    const retry = vi.fn();
    render(
      <>
        <Badge tone="amber">Waiting</Badge>
        <Skeleton label="Loading orders" />
        <EmptyState title="Nothing is waiting.">
          <Button>Open orders</Button>
        </EmptyState>
        <ErrorState message="Orders could not be loaded." onRetry={retry} />
      </>,
    );
    expect(screen.getByText("Waiting").className).toContain("text-ad-amber-ink");
    expect(screen.getByRole("status", { name: "Loading orders" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open orders" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
  });

  it("tabs move with the arrow keys and show waiting counts", () => {
    function Harness() {
      const [value, setValue] = useState<"a" | "b" | "c">("a");
      return (
        <Tabs
          label="Orders"
          value={value}
          onChange={setValue}
          tabs={[
            { value: "a", label: "Needs a rider", count: 3 },
            { value: "b", label: "Active", count: 0 },
            { value: "c", label: "All" },
          ]}
        />
      );
    }
    render(<Harness />);
    const first = screen.getByRole("tab", { name: /Needs a rider/ });
    expect(within(first).getByText("3")).toBeTruthy();
    expect(within(screen.getByRole("tab", { name: "Active" })).queryByText("0")).toBeNull();
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "All" }).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "All" }));
  });

  it("the drawer keeps focus inside, closes on Esc and gives focus back", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Order #41
          </button>
          {open && (
            <Drawer title="Order #41" onClose={() => setOpen(false)} footer={<Button>Assign rider</Button>}>
              <p>Details</p>
            </Drawer>
          )}
        </>
      );
    }
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Order #41" });
    await userEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Order #41" });
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Close" }));
    await userEvent.tab();
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Assign rider" }));
    await userEvent.tab();
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Close" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("a map frame falls back without tiles and shows its legend", () => {
    render(
      <MapFrame label="Town map" configured={false} fallback={<p>Kalibo, Numancia</p>} legend={[{ label: "Riders online", className: "bg-ad-blue" }]}>
        <div>map</div>
      </MapFrame>,
    );
    expect(within(screen.getByRole("region", { name: "Town map" })).getByText("Kalibo, Numancia")).toBeTruthy();
    expect(screen.getByText("Riders online")).toBeTruthy();
  });
});

type Row = { id: number; shop: string; total: number };
const ROWS: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, shop: `Shop ${String(i + 1).padStart(2, "0")}`, total: (i * 13) % 30 }));
const COLUMNS: Column<Row>[] = [
  { key: "shop", header: "Shop", cell: (r) => r.shop, sortBy: (r) => r.shop },
  { key: "total", header: "Total", cell: (r) => r.total, sortBy: (r) => r.total, align: "right" },
];

describe("table (UI4-0)", () => {
  it("pages, sorts, searches and opens a row", async () => {
    const onOpen = vi.fn();
    render(
      <Table
        caption="Orders"
        rows={ROWS}
        columns={COLUMNS}
        rowKey={(r) => r.id}
        rowLabel={(r) => r.shop}
        onOpen={onOpen}
        openKey={2}
        searchText={(r) => r.shop}
        empty="No orders."
      />,
    );
    // UI12-2: 10 rows a page by default (plus the header row).
    expect(screen.getAllByRole("row")).toHaveLength(11);
    expect(screen.getByRole("row", { name: "Shop 02" }).className).toContain("bg-ad-green-soft");
    await userEvent.click(screen.getByRole("button", { name: "Shop 03" }));
    expect(onOpen).toHaveBeenCalledWith(ROWS[2]);
    await userEvent.click(screen.getByRole("button", { name: "Total" }));
    await userEvent.click(screen.getByRole("button", { name: /Total/ }));
    expect(screen.getByRole("columnheader", { name: /Total/ }).getAttribute("aria-sort")).toBe("descending");
    await userEvent.type(screen.getByLabelText("Search orders"), "Shop 1");
    expect(screen.getAllByRole("row")).toHaveLength(11);
    await userEvent.clear(screen.getByLabelText("Search orders"));
    await userEvent.type(screen.getByLabelText("Search orders"), "nothing");
    expect(screen.getByText("No orders.")).toBeTruthy();
  });
});

describe("root, confirm and toast (UI4-0)", () => {
  function ConfirmHarness({ onResult }: { onResult: (result: AdminConfirmResult) => void }) {
    const confirm = useAdminConfirm();
    const toast = useToast();
    return (
      <>
        <button
          type="button"
          onClick={async () =>
            onResult(
              await confirm({
                title: "Hide review?",
                confirmLabel: "Hide review",
                danger: true,
                change: { before: "Shown", after: "Hidden" },
                reasons: ["Spam", "Other"],
              }),
            )
          }
        >
          Hide
        </button>
        <button
          type="button"
          onClick={async () => onResult(await confirm({ title: "Delete Kalibo?", confirmLabel: "Delete area", typeToConfirm: "DELETE" }))}
        >
          Delete
        </button>
        <button type="button" onClick={() => toast("Review hidden")}>
          Toast
        </button>
      </>
    );
  }

  it("sets data-admin and remembers the theme", async () => {
    localStorage.setItem(THEME_KEY, "dark");
    function Toggle() {
      const { theme, setMode } = useAdminTheme();
      return (
        <button type="button" onClick={() => setMode(theme === "dark" ? "light" : "dark")}>
          Theme {theme}
        </button>
      );
    }
    const { container } = render(
      <AdminRoot>
        <Toggle />
      </AdminRoot>,
    );
    const root = container.querySelector("[data-admin]")!;
    expect(root.getAttribute("data-theme")).toBe("dark");
    await userEvent.click(screen.getByRole("button", { name: "Theme dark" }));
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(localStorage.getItem(THEME_KEY)).toBe("light");
  });

  it("confirm shows before and after and needs a reason; Other needs words", async () => {
    const onResult = vi.fn();
    render(
      <AdminRoot>
        <ConfirmHarness onResult={onResult} />
      </AdminRoot>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Hide" }));
    const dialog = screen.getByRole("alertdialog", { name: "Hide review?" });
    expect(within(dialog).getByText("Shown")).toBeTruthy();
    expect(within(dialog).getByText("Hidden")).toBeTruthy();
    expect(within(dialog).getByText(/recorded in the audit log/)).toBeTruthy();
    const go = within(dialog).getByRole("button", { name: "Hide review" }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    await userEvent.click(within(dialog).getByLabelText("Other"));
    await userEvent.type(within(dialog).getByLabelText("Other reason"), "abc");
    expect(go.disabled).toBe(true);
    await userEvent.type(within(dialog).getByLabelText("Other reason"), " def");
    await userEvent.click(go);
    expect(onResult).toHaveBeenCalledWith({ ok: true, reason: "abc def" });
  });

  it("type-to-confirm, Esc cancels", async () => {
    const onResult = vi.fn();
    render(
      <AdminRoot>
        <ConfirmHarness onResult={onResult} />
      </AdminRoot>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.keyboard("{Escape}");
    expect(onResult).toHaveBeenLastCalledWith({ ok: false });
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("alertdialog");
    await userEvent.type(within(dialog).getByLabelText("Type DELETE to confirm"), "DELETE");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete area" }));
    expect(onResult).toHaveBeenLastCalledWith({ ok: true, reason: undefined });
  });

  it("a toast repeats the action and goes away", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <AdminRoot>
        <ConfirmHarness onResult={vi.fn()} />
      </AdminRoot>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Toast" }));
    expect(screen.getByText("Review hidden")).toBeTruthy();
    act(() => vi.advanceTimersByTime(TOAST_MS + 10));
    expect(screen.queryByText("Review hidden")).toBeNull();
    vi.useRealTimers();
  });
});
