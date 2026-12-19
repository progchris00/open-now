import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import DeliveryDetailsPage from "../delivery-details/page";

vi.mock("next/server", () => ({ connection: vi.fn() }));

test("without a map key the preview says to use the address and landmark", async () => {
  vi.stubEnv("NEXT_PUBLIC_MAP_STYLE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_MAP_RASTER_URL", "");
  try {
    render(await DeliveryDetailsPage());
    expect(screen.getByText(/Map unavailable/)).toBeDefined();
    const form = screen.getByRole("form", { name: "Delivery address" });
    expect(fireEvent.submit(form)).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});
