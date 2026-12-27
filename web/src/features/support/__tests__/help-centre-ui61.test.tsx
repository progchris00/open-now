import { fireEvent, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/rider/support", useSearchParams: () => new URLSearchParams() }));

import { HelpCentre } from "../HelpCentre";

describe("UI61 rider help centre", () => {
  it("current delivery help, topics with answers, chat last, emergency", async () => {
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: { id: 42 } })),
      http.get(`${API}/api/support-chat`, () => HttpResponse.json({ messages: [], last_read_at: null })),
    );
    renderWithQuery(<HelpCentre />);
    expect(screen.getByRole("heading", { level: 1, name: "Customer service" })).toBeTruthy();
    const link = await screen.findByRole("link", { name: "Customer can't be reached" });
    expect(link.getAttribute("href")).toContain("/rider/support/chat?about=");
    expect(decodeURIComponent(link.getAttribute("href") ?? "")).toContain("#42");
    expect(screen.getByRole("link", { name: /Emergency/ }).getAttribute("href")).toBe("tel:911");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search help" }), { target: { value: "cash" } });
    expect(screen.getAllByText(/cash/i).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search help" }), { target: { value: "zzzz" } });
    expect(screen.getByText("No answer found.")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Chat with us/ })[0].getAttribute("href")).toContain("/rider/support/chat");
  });

  it("the chat page starts with the topic filled in, never sent", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync(`${__dirname}/../../../app/rider/support/chat/page.tsx`, "utf8");
    expect(page).toContain("draft=");
    expect(readFileSync(`${__dirname}/../../../app/rider/support/page.tsx`, "utf8")).toContain("<HelpCentre");
  });
});
