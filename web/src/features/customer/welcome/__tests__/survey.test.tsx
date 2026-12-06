import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { PreferencesCard } from "../PreferencesCard";
import { WelcomeSurvey } from "../WelcomeSurvey";

const STATE = {
  categories: [],
  order_for: "",
  times: [],
  budget: "",
  ask: true,
  options: { categories: [{ slug: "bakery", name: "Bakery" }, { slug: "food", name: "Food" }] },
};

describe("Welcome survey (C6)", () => {
  it("saves the chosen answers", async () => {
    let saved: unknown = null;
    server.use(
      http.get(`${API}/api/me/preferences`, () => HttpResponse.json(STATE)),
      http.put(`${API}/api/me/preferences`, async ({ request }) => {
        saved = await request.json();
        return HttpResponse.json({ ...STATE, ask: false });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<WelcomeSurvey />);

    await user.click(await screen.findByRole("button", { name: "Bakery" }));
    await user.click(screen.getByRole("button", { name: "Family" }));
    await user.click(screen.getByRole("button", { name: "Dinner" }));
    await user.click(screen.getByRole("button", { name: "Show my shops" }));

    await vi.waitFor(() =>
      expect(saved).toEqual({ categories: ["bakery"], order_for: "family", times: ["dinner"], budget: "" }),
    );
  });

  it("can be skipped", async () => {
    const skipped: number[] = [];
    server.use(
      http.get(`${API}/api/me/preferences`, () => HttpResponse.json(STATE)),
      http.post(`${API}/api/me/preferences/skip`, () => {
        skipped.push(1);
        return HttpResponse.json({ ...STATE, ask: false });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<WelcomeSurvey />);
    await user.click(await screen.findByRole("button", { name: "Skip for now" }));
    await vi.waitFor(() => expect(skipped).toEqual([1]));
  });

  it("is edited later in Account → Preferences", async () => {
    server.use(
      http.get(`${API}/api/me/preferences`, () =>
        HttpResponse.json({ ...STATE, ask: false, categories: ["food"] }),
      ),
    );
    renderWithQuery(<PreferencesCard />);
    const food = await screen.findByRole("button", { name: "Food" });
    expect(food.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Bakery" }).getAttribute("aria-pressed")).toBe("false");
  });
});
