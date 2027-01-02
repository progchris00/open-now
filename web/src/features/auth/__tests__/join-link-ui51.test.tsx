import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("../CodeForm", () => ({ CodeForm: () => null }));

import { SignInScreen } from "../SignInScreen";

describe("UI51-1 sign-in points newcomers to Join", () => {
  it("has a Join link", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SignInScreen />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("link", { name: "Join Openow" }).getAttribute("href")).toBe("/join");
  });
});
