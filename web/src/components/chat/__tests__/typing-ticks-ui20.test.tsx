import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChatBubbles } from "../ChatBubbles";
import { TypingLine, noteTyping } from "../typing";

const tone = { mine: "", theirs: "", muted: "" };
const msg = (id: number, side: string, at: string) => ({ id, side, author: side === "admin" ? "Openow" : "Kape", body: `m${id}`, created_at: at });

afterEach(() => vi.useRealTimers());

describe("ticks and typing (UI20-4)", () => {
  it("Sent ✓ until read, then Seen ✓✓", () => {
    const messages = [msg(1, "party", "2026-12-13T09:00:00+08:00"), msg(2, "admin", "2026-12-13T09:01:00+08:00")];
    const { rerender } = render(<ChatBubbles messages={messages} mySide="admin" seenAt={null} tone={tone} />);
    expect(screen.getByText("Sent ✓")).toBeTruthy();
    rerender(<ChatBubbles messages={messages} mySide="admin" seenAt="2026-12-13T09:05:00+08:00" tone={tone} />);
    expect(screen.getByText("Seen ✓✓")).toBeTruthy();
    expect(screen.queryByText("Sent ✓")).toBeNull();
  });

  it("shows '… is typing' for 6 seconds after the last hint", () => {
    vi.useFakeTimers();
    render(<TypingLine channel="thread:5" who="Kape Kalibo" />);
    expect(screen.queryByText(/typing/)).toBeNull();
    act(() => noteTyping("thread:5"));
    expect(screen.getByText("Kape Kalibo is typing…")).toBeTruthy();
    act(() => noteTyping("thread:9"));
    act(() => vi.advanceTimersByTime(6_100));
    expect(screen.queryByText(/typing/)).toBeNull();
  });
});
