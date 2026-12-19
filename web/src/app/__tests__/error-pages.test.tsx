import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import ErrorPage from "../error";
import NotFound from "../not-found";


describe("error pages (F1)", () => {
  it("a crash says something went wrong, not 'system health'", async () => {
    const reset = vi.fn();
    const error = Object.assign(new Error("boom"), { digest: "468120074" });
    render(<ErrorPage error={error} reset={reset} />);

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeTruthy();
    expect(screen.queryByText(/system health/i)).toBeNull();
    expect(screen.getByText(/468120074/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go home" }).getAttribute("href")).toBe("/");
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalled();
  });

  it("a missing page has its own screen", () => {
    render(<NotFound />);

    expect(screen.getByRole("heading", { name: "Page not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go home" }).getAttribute("href")).toBe("/");
  });
});
