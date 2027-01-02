import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import JoinLayout from "@/app/join/layout";

import { JoinScreen } from "../JoinScreen";

const css = readFileSync(join(__dirname, "..", "..", "..", "app", "globals.css"), "utf8");

describe("Join Openow (UI51-1; UI88: three doors into one town)", () => {
  it("asks the question; three doors as a radio group, Order open first", () => {
    render(<JoinScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "How will you use Openow?" })).toBeTruthy();
    expect(screen.getByText("You only need your mobile number.")).toBeTruthy();
    const group = screen.getByRole("radiogroup", { name: "I want to" });
    const doors = within(group).getAllByRole("radio");
    expect(doors.map((d) => d.getAttribute("aria-label"))).toEqual(["Order, as a customer", "Sell, as a shop", "Deliver, as a rider"]);
    expect(doors.map((d) => d.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
    expect(group.getAttribute("data-open")).toBe("0");
  });

  it("only the open door carries its heading, benefits and link; every photo is decorative and framed on its subject", async () => {
    render(<JoinScreen />);
    const group = screen.getByRole("radiogroup", { name: "I want to" });
    const expectOpen = (verb: string, href: string, cta: string, picture: string) => {
      expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([verb]);
      const links = within(group).getAllByRole("link");
      expect(links).toHaveLength(1);
      expect(links[0].textContent).toBe(cta);
      expect(links[0].getAttribute("href")).toBe(href);
      expect(within(group).getAllByRole("listitem")).toHaveLength(3);
      const open = group.querySelector("[data-door-open]")!;
      expect(open.querySelector("img")!.getAttribute("src")).toBe(picture);
      // A link never sits inside the radio button.
      expect(open.querySelector("[role=radio] a")).toBeNull();
    };
    expectOpen("Order", "/", "Start ordering", "/bg/card-customer.webp");
    await userEvent.click(screen.getByRole("radio", { name: "Sell, as a shop" }));
    expectOpen("Sell", "/merchant", "Open your shop", "/bg/card-merchant.webp");
    await userEvent.click(screen.getByRole("radio", { name: "Deliver, as a rider" }));
    expectOpen("Deliver", "/join/rider", "Start delivering", "/bg/card-rider.webp");
    expect(group.getAttribute("data-open")).toBe("2");
    const imgs = [...group.querySelectorAll("img")];
    expect(imgs).toHaveLength(3);
    expect(imgs.every((img) => img.getAttribute("alt") === "")).toBe(true);
    expect(imgs.map((img) => img.className.match(/object-\[[^\]]+\]/)?.[0])).toEqual(["object-[30%_18%]", "object-[64%_30%]", "object-[74%_40%]"]);
  });

  it("arrow keys choose and focus, with one tab stop", async () => {
    render(<JoinScreen />);
    const doors = screen.getAllByRole("radio");
    expect(doors.map((d) => d.tabIndex)).toEqual([0, -1, -1]);
    doors[0].focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(doors[1]);
    expect(doors[1].getAttribute("aria-checked")).toBe("true");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(document.activeElement).toBe(doors[2]);
  });

  it("the doors glide: grid tracks per open door, photo warms from grey; reduced motion snaps", () => {
    expect(css).toMatch(/\[data-doors\]\[data-open="1"\]/);
    expect(css).toMatch(/transition:[^;]*grid-template-columns/);
    expect(css).toMatch(/grayscale\(1\)/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\[data-doors\]/);
  });

  it("the page is white (UI90b): the dark logo on white, Sign in in the header", () => {
    render(
      <JoinLayout>
        <JoinScreen />
      </JoinLayout>,
    );
    expect(within(screen.getByRole("banner")).getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in?next=/");
    expect(screen.getByAltText("Openow").getAttribute("src")).toBe("/admin/logo/openow-logo-light.png");
    // UI90c: a plain white page, no background photo.
    expect(document.querySelector("[data-join-stage]")!.className).toContain("bg-white");
    expect(document.querySelector("[data-join-wash]")).toBeNull();
  });
});

describe("UI88-3: Join's footer, grouped by who you are (the delivery-app pattern)", () => {
  it("a green band: the brand line, a column per audience with its start and sign-in, Openow, then the legal row", () => {
    render(
      <JoinLayout>
        <JoinScreen />
      </JoinLayout>,
    );
    const footer = screen.getByRole("contentinfo");
    // UI90b: the darker ink green, square (no rounded top).
    expect(footer.className).toContain("bg-[#0b2a1d]");
    expect(footer.className).not.toMatch(/rounded/);
    expect(within(footer).getByText("Order from the shops in your town.")).toBeTruthy();
    const col = (name: string) =>
      within(within(footer).getByRole("navigation", { name }))
        .getAllByRole("link")
        .map((a) => [a.textContent, a.getAttribute("href")]);
    expect(col("For customers")).toEqual([
      ["Start ordering", "/"],
      ["Your orders", "/orders"],
      ["Help centre", "/help"],
    ]);
    expect(col("For shops")).toEqual([
      ["Open your shop", "/merchant"],
      ["Shop sign-in", "/sign-in?next=/merchant"],
    ]);
    expect(col("For riders")).toEqual([
      ["Start delivering", "/join/rider"],
      ["Rider sign-in", "/sign-in?next=/rider"],
    ]);
    expect(col("Openow")).toEqual([
      ["About Openow", "/about"],
      ["Contact us", "/contact"],
      ["Sign in", "/sign-in"],
    ]);
    // UI102: the legal row and the social links.
    const legal = within(within(footer).getByRole("navigation", { name: "Legal" })).getAllByRole("link");
    expect(legal.map((a) => a.getAttribute("href"))).toEqual(["/terms", "/privacy"]);
    expect(footer.textContent).toContain("© Openow 2027");
  });
});
