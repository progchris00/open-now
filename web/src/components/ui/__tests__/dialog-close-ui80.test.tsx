import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Dialog } from "../dialog";

describe("UI80 the modal closes with an X icon", () => {
  it("shows an icon, not the word, and keeps the name Close", async () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Selfie" onClose={onClose}>
        body
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Selfie" });
    expect(dialog.textContent).not.toContain("Close");
    const close = screen.getAllByRole("button", { name: "Close" }).find((b) => dialog.contains(b))!;
    expect(close.querySelector("svg")).toBeTruthy();
    await userEvent.setup().click(close);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
