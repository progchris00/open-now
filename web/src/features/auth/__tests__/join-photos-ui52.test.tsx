import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import JoinLayout from "@/app/join/layout";

import { JoinScreen } from "../JoinScreen";

describe("UI52-1 Join photos", () => {
  it("each card's top picture is a text-free photo crop", () => {
    render(<JoinScreen />);
    const pictures = screen.getAllByRole("article").map((card) => card.querySelector("img")!.getAttribute("src"));
    expect(pictures).toEqual(["/bg/card-customer.webp", "/bg/card-merchant.webp", "/bg/card-rider.webp"]);
  });

  it("the page sits on a blurred photo under a deep green wash, with the light logo", () => {
    const { container } = render(
      <JoinLayout>
        <p>child</p>
      </JoinLayout>,
    );
    const backdrop = container.querySelector("[data-join-bg]")!;
    expect(backdrop.getAttribute("aria-hidden")).toBe("true");
    expect(backdrop.className).toContain("bg-[url(/bg/join.webp)]");
    expect(screen.getByAltText("Openow").getAttribute("src")).toBe("/admin/logo/openow-logo-dark.png");
  });
});
