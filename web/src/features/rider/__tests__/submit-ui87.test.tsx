import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderGate } from "../RiderGate";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

const ready = {
  id: 1,
  area: 1,
  area_name: "Kalibo",
  name: "Pedro Penduko",
  place: null,
  place_label: "Poblacion, Kalibo, Aklan",
  status: "pending",
  online: false,
  cash_on_hand: "0.00",
  has_license: true,
  has_selfie: true,
  orientation_done: true,
  orientation_url: "https://example.org/video",
  docs_changed_at: null,
  submitted_at: null,
};

let current: Record<string, unknown>;
let submits = 0;

beforeEach(() => {
  current = { ...ready };
  submits = 0;
  server.use(
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(current)),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639171234567", name: "Pedro Penduko", status: "active" })),
    http.post(`${API}/api/rider/submit`, () => {
      submits += 1;
      current = { ...current, submitted_at: "2027-01-02T09:30:00+08:00" };
      return HttpResponse.json(current);
    }),
  );
});

describe("UI87-6: the rider reviews everything, then submits it", () => {
  it("once every step is done the review opens with everything filled and uploaded", async () => {
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
    const review = await screen.findByRole("dialog", { name: "Check your sign-up" });
    const facts = within(review);
    expect(facts.getByText("Pedro Penduko")).toBeTruthy();
    expect(facts.getByText("Kalibo")).toBeTruthy();
    expect(facts.getByText("Poblacion, Kalibo, Aklan")).toBeTruthy();
    expect(facts.getByText("+63 917 123 4567")).toBeTruthy();
    expect(facts.getByRole("img", { name: "Your driver's license" }).getAttribute("src")).toBe("/api/rider/photos/license");
    expect(facts.getByRole("img", { name: "Your selfie" }).getAttribute("src")).toBe("/api/rider/photos/selfie");
    expect(facts.getByText("Watched")).toBeTruthy();
  });

  it("Go back and edit closes it; the Review and submit card opens it again", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
    await user.click(await screen.findByRole("button", { name: "Go back and edit" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Review and submit" }));
    expect(screen.getByRole("dialog", { name: "Check your sign-up" })).toBeTruthy();
  });

  it("submitting asks to confirm, says it takes time and that a text follows, then shows it was sent", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
    await user.click(await screen.findByRole("button", { name: "Submit for review" }));
    const confirm = screen.getByRole("dialog", { name: "Submit for review?" });
    expect(confirm.textContent).toContain("This can take some time.");
    expect(confirm.textContent).toContain("we text you at +63 917 123 4567");

    await user.click(within(confirm).getByRole("button", { name: "Not yet" }));
    expect(screen.getByRole("dialog", { name: "Check your sign-up" })).toBeTruthy();
    expect(submits).toBe(0);

    await user.click(screen.getByRole("button", { name: "Submit for review" }));
    await user.click(within(screen.getByRole("dialog", { name: "Submit for review?" })).getByRole("button", { name: "Submit" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Submitted for review" })).toBeTruthy();
    expect(submits).toBe(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText(/Sent Jan 2\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Review and submit" })).toBeNull();
  });

  it("not ready: no review yet; already submitted: no review again", async () => {
    current = { ...ready, orientation_done: false };
    const { unmount } = renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
    await screen.findByRole("progressbar", { name: "Sign-up progress" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Review and submit" })).toBeNull();
    unmount();

    current = { ...ready, submitted_at: "2027-01-02T09:30:00+08:00" };
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
    expect(await screen.findByRole("heading", { level: 1, name: "Submitted for review" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
