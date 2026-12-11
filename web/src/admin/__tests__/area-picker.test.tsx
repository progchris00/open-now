import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AreasMap } from "@/components/map/AreasMap";

import { overlaps } from "../areas/AreasDesk";

const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };

describe("area picker (UI9-4)", () => {
  it("overlap check: two circles touch when the centres are closer than both radii", () => {
    const a = { id: 1, name: "A", center: { latitude: 11.7, longitude: 122.36 }, radiusKm: 5, active: true };
    const near = { ...a, id: 2, name: "Near", center: { latitude: 11.75, longitude: 122.36 } };
    const far = { ...a, id: 3, name: "Far", center: { latitude: 12.2, longitude: 122.36 } };
    expect(overlaps(a, [a, near, far]).map((c) => c.name)).toEqual(["Near"]);
  });

  it("while editing, the hint says to click the map; a failed map offers Try again", async () => {
    const user = userEvent.setup();
    let mounts = 0;
    const driver = {
      mount: (o: { onError: (m: string) => void }) => {
        mounts += 1;
        if (mounts === 1) queueMicrotask(() => o.onError("tiles failed"));
        return { update: () => undefined, destroy: () => undefined };
      },
    };
    const circle = { id: 1, name: "A", center: { latitude: 11.7, longitude: 122.36 }, radiusKm: 5, active: true };
    render(<AreasMap circles={[circle]} selected={1} driver={driver as never} config={CONFIG} />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(mounts).toBe(2);
    expect(screen.getByText(/Click the map to place the centre/)).toBeTruthy();
    vi.restoreAllMocks();
  });
});
