import { useQueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { http } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";

import CustomerLayout from "../(customer)/layout";
import { makeQueryClient, Providers } from "../providers";


vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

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
    // The shell asks who is signed in (X1 mode switch); keep it pending.
    server.use(http.all(`${API}/api/*`, () => new Promise<never>(() => {})));
    render(
      <Providers>
        <CustomerLayout>
          <h1>Shops near you</h1>
        </CustomerLayout>
      </Providers>,
    );

    expect(screen.getByRole("heading", { name: "Shops near you" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
  });

});
