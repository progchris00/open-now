import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderGate } from "../RiderGate";

const pending = {
  id: 1, area: 1, area_name: "Kalibo", name: "Pedro", status: "pending", online: false, cash_on_hand: "0.00",
  has_license: true, has_selfie: false, orientation_done: false, orientation_url: "https://example.org/video",
};

function newRider() {
  server.use(
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(null)),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "customer", mobile: "+639171234567", name: "", status: "active" })),
    http.get(`${API}/api/areas`, () => HttpResponse.json([{ id: 1, name: "Kalibo" }])),
  );
  renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
}

describe("UI51-2 rider sign-up", () => {
  it("opens with a dark header panel: the title, a faint rider photo and the perks as chips", async () => {
    newRider();
    const hero = await screen.findByRole("region", { name: "Deliver with Openow" });
    expect(hero.getAttribute("data-hero")).toBe("");
    // UI52-2: a faint rider photo sits behind the panel's words.
    const photo = hero.querySelector("img[data-hero-photo]")!;
    expect(photo.getAttribute("src")).toBe("/bg/rider-panel.webp");
    expect(photo.getAttribute("alt")).toBe("");
    expect(photo.className).toMatch(/opacity-/);
    expect(within(within(hero).getByRole("list", { name: "Why ride with Openow" })).getAllByRole("listitem")).toHaveLength(3);
  });

  it("names every step under the track and keeps the button in thumb reach", async () => {
    newRider();
    const track = await screen.findByRole("list", { name: "Sign-up steps" });
    expect(within(track).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Details, now", "License", "Selfie", "Orientation"]);
    expect(screen.getByRole("button", { name: "Sign up as a rider" }).closest("[data-sticky-cta]")).toBeTruthy();
  });

  it("after signing up, done steps fold to one line and the steps to do stay open", async () => {
    server.use(http.get(`${API}/api/rider/me`, () => HttpResponse.json(pending)));
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
    const steps = await screen.findByRole("list", { name: "Your steps" });
    const items = within(steps).getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-step"))).toEqual(["done", "done", "todo", "todo"]);
    expect(within(items[1]).queryByRole("button")).toBeNull();
    expect(within(items[2]).getByLabelText("Selfie")).toBeTruthy();
  });

  it("UI52-2: the sign-up page sits on a faint blurred road photo", async () => {
    newRider();
    await screen.findByRole("region", { name: "Deliver with Openow" });
    const bg = document.querySelector("[data-page-photo]")!;
    expect(bg.getAttribute("aria-hidden")).toBe("true");
    expect(bg.className).toContain("bg-[url(/bg/rider-road.webp)]");
  });
});
