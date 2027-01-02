import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { PokeDialog } from "../PokeDialog";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const CHECKIN = {
  date: "2026-12-11", answer: null, opens: null, closes: null, reason: "", message: "",
  usual_opens: "08:00", usual_closes: "17:00", usual_closed: false, window_opens_at: null, must_answer: false,
};

describe("a poke pops up the check-in in the merchant app (UI15-5)", () => {
  it("shows the check-in question when Openow asks, even mid-shift", async () => {
    server.use(http.get(`${API}/api/merchant/checkin`, () => HttpResponse.json({ ...CHECKIN, poked_at: "2026-12-11T09:00:00+08:00" })));
    renderWithQuery(<PokeDialog />);
    const dialog = await screen.findByRole("dialog", { name: "Are you open today?" });
    expect(dialog.textContent).toContain("Openow is asking");
  });

  it("nothing when there is no poke or it's answered", async () => {
    server.use(http.get(`${API}/api/merchant/checkin`, () => HttpResponse.json({ ...CHECKIN, poked_at: null })));
    renderWithQuery(<PokeDialog />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
