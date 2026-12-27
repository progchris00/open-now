import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { TopProgress } from "../shell/TopProgress";
import { Button } from "../ui/button";

describe("UI47-2 loading states", () => {
  it("a busy button shows a spinner, says it is busy and cannot be pressed again", () => {
    render(<Button busy>Approve</Button>);
    const button = screen.getByRole("button", { name: "Approve" });
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.querySelector("[data-spinner]")).toBeTruthy();
  });

  it("the top progress bar waits 250 ms, so quick loads never flash it", async () => {
    vi.useFakeTimers();
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <TopProgress />
      </QueryClientProvider>,
    );
    let resolve: (v: number) => void = () => undefined;
    act(() => {
      void client.fetchQuery({ queryKey: ["slow"], queryFn: () => new Promise<number>((r) => (resolve = r)) });
    });
    act(() => vi.advanceTimersByTime(100));
    expect(document.querySelector("[data-top-progress]")).toBeNull();
    act(() => vi.advanceTimersByTime(200));
    const bar = document.querySelector("[data-top-progress]");
    expect(bar).toBeTruthy();
    expect(bar!.getAttribute("aria-hidden")).toBe("true");
    await act(async () => {
      resolve(1);
      await Promise.resolve();
    });
    act(() => vi.advanceTimersByTime(50));
    expect(document.querySelector("[data-top-progress]")).toBeNull();
    vi.useRealTimers();
  });

  it("every admin button that waits on a mutation shows busy, not just disabled", () => {
    const root = join(__dirname, "..");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (name === "__tests__") continue;
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith(".tsx")) files.push(path);
      }
    };
    walk(root);
    const missing: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/<Button\b([^<]*?)disabled=\{(\w+)\.isPending\}/g)) {
        if (!new RegExp(`busy=\\{${m[2]}\\.isPending\\}`).test(text)) missing.push(`${file}: ${m[2]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("a refreshing table shows a shimmer bar along its top", () => {
    const table = readFileSync(join(__dirname, "../ui/table.tsx"), "utf8");
    expect(table).toMatch(/server\?\.busy && <span data-table-progress/);
  });
});
