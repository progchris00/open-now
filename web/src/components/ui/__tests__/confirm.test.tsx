import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConfirmProvider, useConfirm, useUndo } from "../confirm";

type Result = { ok: boolean; reason?: string };

function Harness({ options, onResult }: { options: Parameters<ReturnType<typeof useConfirm>>[0]; onResult: (r: Result) => void }) {
  const confirm = useConfirm();
  return (
    <button type="button" onClick={() => void confirm(options).then(onResult)}>
      Open
    </button>
  );
}

function renderWith(options: Parameters<ReturnType<typeof useConfirm>>[0]) {
  const onResult = vi.fn();
  render(
    <ConfirmProvider>
      <Harness options={options} onResult={onResult} />
    </ConfirmProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  return onResult;
}

describe("useConfirm (G2)", () => {
  it("shows an alert dialog and resolves ok on confirm", async () => {
    const onResult = renderWith({ title: "Cash received?", body: "₱535 from the rider.", confirmLabel: "Yes, received" });

    expect(screen.getByRole("alertdialog", { name: "Cash received?" })).toBeTruthy();
    expect(screen.getByText("₱535 from the rider.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes, received" })));
    expect(onResult).toHaveBeenCalledWith({ ok: true });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("Escape cancels", async () => {
    const onResult = renderWith({ title: "Archive?", confirmLabel: "Archive" });
    await act(async () => fireEvent.keyDown(document, { key: "Escape" }));
    expect(onResult).toHaveBeenCalledWith({ ok: false });
  });

  it("a reason is needed; Other needs 5 characters", async () => {
    const onResult = renderWith({
      title: "Reject order?",
      confirmLabel: "Reject",
      danger: true,
      reasons: ["Out of stock", "Other"],
    });
    const reject = screen.getByRole("button", { name: "Reject" });
    expect(reject).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "abc" } });
    expect(reject).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Closed early" } });
    expect(reject).toHaveProperty("disabled", false);
    await act(async () => fireEvent.click(reject));
    expect(onResult).toHaveBeenCalledWith({ ok: true, reason: "Closed early" });
  });

  it("a preset reason is sent as it is", async () => {
    const onResult = renderWith({ title: "Reject order?", confirmLabel: "Reject", reasons: ["Out of stock", "Other"] });
    fireEvent.click(screen.getByRole("radio", { name: "Out of stock" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Reject" })));
    expect(onResult).toHaveBeenCalledWith({ ok: true, reason: "Out of stock" });
  });

  it("type-to-confirm keeps the button off until the word matches", () => {
    renderWith({ title: "Delete account?", confirmLabel: "Delete", typeToConfirm: "DELETE" });
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: "DELETE" } });
    expect(button).toHaveProperty("disabled", false);
  });
});

describe("useUndo (G2)", () => {
  function UndoHarness({ onUndo }: { onUndo: () => void }) {
    const undo = useUndo();
    return (
      <button type="button" onClick={() => undo("Marked sold out", onUndo)}>
        Sold out
      </button>
    );
  }

  it("shows an Undo toast for 5 seconds", () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();
    render(
      <ConfirmProvider>
        <UndoHarness onUndo={onUndo} />
      </ConfirmProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Sold out" }));
    expect(screen.getByRole("status").textContent).toContain("Marked sold out");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Sold out" }));
    act(() => vi.advanceTimersByTime(5_000));
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    vi.useRealTimers();
  });
});
