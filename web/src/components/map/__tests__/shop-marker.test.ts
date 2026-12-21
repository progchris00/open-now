import { describe, expect, it } from "vitest";

import { shopMarkerElement } from "../shopMarker";

describe("shop markers on the areas map (UI16-3)", () => {
  it("shows the shop's photo as a round logo", () => {
    const el = shopMarkerElement({ id: 1, name: "Kape", at: { latitude: 1, longitude: 1 }, photo: "/media/k.jpg", state: "open" });
    expect(el.getAttribute("aria-label")).toBe("Kape, open now");
    expect(el.querySelector("img")?.getAttribute("src")).toBe("/media/k.jpg");
    expect(el.dataset.state).toBe("open");
  });

  it("no photo, or a broken one: a store icon in the state colour", () => {
    const el = shopMarkerElement({ id: 2, name: "Inasal", at: { latitude: 1, longitude: 1 }, photo: null, state: "silent" });
    expect(el.querySelector("img")).toBeNull();
    expect(el.querySelector("svg")).toBeTruthy();
    expect(el.getAttribute("aria-label")).toBe("Inasal, no answer yet");
    const broken = shopMarkerElement({ id: 3, name: "B", at: { latitude: 1, longitude: 1 }, photo: "/bad.jpg", state: "closed" });
    broken.querySelector("img")!.dispatchEvent(new Event("error"));
    expect(broken.querySelector("img")).toBeNull();
    expect(broken.querySelector("svg")).toBeTruthy();
  });
});
