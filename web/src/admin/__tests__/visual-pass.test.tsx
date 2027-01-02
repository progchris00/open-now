import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AreasMap } from "@/components/map/AreasMap";

import { HourChart } from "../desk/Stats";

const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };
const driver = { mount: () => ({ update: () => undefined, destroy: () => undefined }) };

describe("visual pass (UI10-10)", () => {
  it("the map shows our one attribution line (MapLibre's own is turned off in the driver)", () => {
    render(<AreasMap circles={[]} selected={null} driver={driver} config={CONFIG} />);
    expect(screen.getAllByText("© CARTO, © OpenStreetMap contributors")).toHaveLength(1);
  });

  it("hour labels sit outside the stretched chart, so they are never squashed", () => {
    const { container } = render(<HourChart today={Array(24).fill(0)} lastWeek={Array(24).fill(0)} now={10} />);
    expect(container.querySelector("svg text")).toBeNull();
    for (const label of ["12am", "6am", "12pm", "6pm"]) expect(screen.getByText(label)).toBeTruthy();
  });
});
