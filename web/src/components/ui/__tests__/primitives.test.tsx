import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Badge } from "../badge";
import { Button } from "../button";
import { Card, CardTitle } from "../card";
import { Field, Input, Select, Textarea } from "../field";
import { Placeholder } from "../placeholder";
import { EmptyState, ErrorState, LoadingState } from "../states";


describe("UI primitives", () => {
  it("Button is a plain button by default and merges classes", () => {
    render(<Button className="mt-2">Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });

    expect(button).toHaveProperty("type", "button");
    expect(button.className).toContain("bg-brand");
    expect(button.className).toContain("mt-2");
  });

  it("Button variants swap the colour utilities", () => {
    render(<Button variant="danger" size="lg">Reject</Button>);

    const button = screen.getByRole("button", { name: "Reject" });
    expect(button.className).toContain("bg-danger");
    expect(button.className).not.toContain("bg-brand ");
  });

  it("Card and CardTitle render a titled section", () => {
    render(
      <Card aria-label="Totals">
        <CardTitle>Totals</CardTitle>
      </Card>,
    );

    expect(screen.getByRole("region", { name: "Totals" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Totals" })).toBeTruthy();
  });

  it("Field labels its control and shows a hint until there is an error", () => {
    const { rerender } = render(
      <Field label="Mobile number" hint="09XX XXX XXXX">
        <Input name="phone" />
      </Field>,
    );
    expect(screen.getByLabelText(/Mobile number/)).toBeTruthy();
    expect(screen.getByText("09XX XXX XXXX")).toBeTruthy();

    rerender(
      <Field label="Mobile number" hint="09XX XXX XXXX" error="Enter 11 digits">
        <Input name="phone" aria-invalid />
      </Field>,
    );
    expect(screen.queryByText("09XX XXX XXXX")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("Enter 11 digits");
  });

  it("Textarea and Select are styled controls", () => {
    render(
      <>
        <Textarea aria-label="Note" />
        <Select aria-label="Reason">
          <option>Closed</option>
        </Select>
      </>,
    );

    expect(screen.getByLabelText("Note").className).toContain("rounded-control");
    expect(screen.getByLabelText("Reason").className).toContain("rounded-control");
  });

  it("Badge picks its tone", () => {
    render(<Badge tone="warning">Pending</Badge>);

    expect(screen.getByText("Pending").className).toContain("bg-warning-soft");
  });

  it("Placeholder is a decorative labelled block", () => {
    render(<Placeholder label="Shop photo" />);

    const block = screen.getByText("Shop photo");
    expect(block.getAttribute("aria-hidden")).toBe("true");
  });

  it("states announce loading, empty and error", () => {
    const retry = vi.fn();
    render(
      <>
        <LoadingState />
        <EmptyState title="No shops yet">Try another area.</EmptyState>
        <ErrorState message="Could not load" onRetry={retry} />
      </>,
    );

    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(screen.getByText("Try another area.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("states work without optional parts", () => {
    render(
      <>
        <EmptyState title="Nothing here" />
        <ErrorState message="Failed" />
      </>,
    );

    expect(screen.getByText("Nothing here")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
