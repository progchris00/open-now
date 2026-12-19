import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { APP_TONE, ChatBubbles } from "../ChatBubbles";
import { TypingLine, noteTyping } from "../typing";

const photo = { id: 1, side: "admin", author: "Openow", body: "", created_at: "2026-12-19T08:00:00+08:00", photo_url: "/media/p.jpg" };

describe("photo viewer and typing dots (UI39-5)", () => {
  it("a chat photo opens full screen and closes with the button or Escape", async () => {
    const user = userEvent.setup();
    render(<ChatBubbles messages={[photo]} mySide="party" tone={APP_TONE} />);
    await user.click(screen.getByRole("button", { name: "Open photo from Openow" }));
    const viewer = screen.getByRole("dialog", { name: "Photo from Openow" });
    expect(viewer.querySelector("img")?.getAttribute("src")).toBe("/media/p.jpg");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close photo" }));
    await user.click(screen.getByRole("button", { name: "Close photo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open photo from Openow" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the bubble variant shows three dots with a spoken label", () => {
    render(<TypingLine channel="dots" who="Openow" variant="bubble" />);
    act(() => noteTyping("dots"));
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Openow is typing…");
    expect(status.querySelectorAll("[data-dot]")).toHaveLength(3);
  });
});
