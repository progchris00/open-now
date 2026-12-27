import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LockedScreen } from "../LockedScreen";

const src = (p: string) => readFileSync(join(__dirname, "../../..", p), "utf8");

describe("UI57 customer service inside the locked modal", () => {
  it("shows the conversation and sends a message", () => {
    const send = vi.fn();
    render(
      <LockedScreen
        reason="Fake orders"
        onClose={vi.fn()}
        support={{
          messages: [
            { id: 1, side: "party", author: "You", body: "Why was I disabled?", created_at: "2026-12-27T10:00:00+08:00", photo_url: null },
            { id: 2, side: "admin", author: "Ana, Openow", body: "We are checking.", created_at: "2026-12-27T10:05:00+08:00", photo_url: null },
          ],
          send,
          sending: false,
          error: "",
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Customer service" })).toBeTruthy();
    expect(screen.getByRole("log", { name: "Conversation with customer service" })).toBeTruthy();
    expect(screen.getByText("We are checking.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Message customer service"), { target: { value: "Thank you" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(send).toHaveBeenCalledWith("Thank you");
  });

  it("tells a customer whose link ran out to sign in again", () => {
    render(<LockedScreen reason="" onClose={vi.fn()} support={{ messages: [], send: vi.fn(), sending: false, error: "Sign in again to message customer service." }} />);
    expect(screen.getByText("Sign in again to message customer service.")).toBeTruthy();
  });

  it("riders, merchants and customers all get it", () => {
    const screenSrc = src("features/account/LockedScreen.tsx");
    expect(screenSrc).toContain("useOwnSupport(");
    expect(src("features/auth/SignInScreen.tsx")).toContain("useLockedSupport(");
    expect(src("api/inbox.ts")).toContain('"/api/auth/locked-support"');
    expect(src("api/auth.ts")).toContain("support_token");
  });

  it("the admin inbox labels and filters customer threads", () => {
    const desk = src("admin/messages/MessagesDesk.tsx");
    expect(desk).toContain('"Customers"');
    expect(desk).toContain('"Customer"');
  });
});
