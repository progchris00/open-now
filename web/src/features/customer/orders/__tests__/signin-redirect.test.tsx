import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrderStatus } from "../OrderStatus";

vi.mock("next/navigation", () => ({ usePathname: () => "/orders/42" }));

describe("Order link from the SMS (C4)", () => {
  it("asks a signed-out visitor to sign in and come back to the order", async () => {
    server.use(
      http.get(`${API}/api/orders/42`, () =>
        HttpResponse.json({ detail: "Authentication credentials were not provided." }, { status: 403 }),
      ),
      http.get(`${API}/api/auth/me`, () => HttpResponse.json({}, { status: 403 })),
    );
    renderWithQuery(<OrderStatus orderId={42} />);

    const link = await screen.findByRole("link", { name: "Sign in to see your order" });
    expect(link.getAttribute("href")).toBe("/sign-in?next=%2Forders%2F42");
  });
});
