import { useQueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import CustomerLayout from "../(customer)/layout";
import AdminPage from "../admin/page";
import MerchantPage from "../merchant/page";
import { makeQueryClient, Providers } from "../providers";
import RiderPage from "../rider/page";


vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

function ClientProbe() {
  const client = useQueryClient();
  return <p>{client.getDefaultOptions().queries?.retry === 2 ? "ready" : "no"}</p>;
}

describe("role pages and providers", () => {
  it("provides one query client with retries for weak signal", () => {
    render(
      <Providers>
        <ClientProbe />
      </Providers>,
    );

    expect(screen.getByText("ready")).toBeTruthy();
    expect(makeQueryClient().getDefaultOptions().mutations?.retry).toBe(0);
  });

  it("wraps customer pages in the customer shell", () => {
    render(
      <CustomerLayout>
        <h1>Shops near you</h1>
      </CustomerLayout>,
    );

    expect(screen.getByRole("heading", { name: "Shops near you" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
  });

  it.each([
    [MerchantPage, "Your shop"],
    [RiderPage, "Rider home"],
    [AdminPage, "Dashboard"],
  ])("renders each role home", (Page, heading) => {
    render(<Page />);

    expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
  });
});
