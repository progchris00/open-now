import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { DocumentViewer } from "../document-viewer";

const docs = [
  { src: "/a.jpg", label: "Selfie of Ana" },
  { src: "/b.jpg", label: "License of Ana" },
];

describe("UI84-9b compare documents", () => {
  it("opens both documents side by side, labelled, and closes back to the button", async () => {
    render(<DocumentViewer documents={docs} compare />);
    const button = screen.getByRole("button", { name: "Compare side by side" });
    await userEvent.click(button);
    const dialog = screen.getByRole("dialog", { name: "Compare documents" });
    expect(within(dialog).getByRole("img", { name: "Selfie of Ana" })).toBeTruthy();
    expect(within(dialog).getByRole("img", { name: "License of Ana" })).toBeTruthy();
    expect(within(dialog).getByText("Selfie of Ana", { selector: "figcaption" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers compare only with two or more documents, and only when asked", () => {
    const { rerender } = render(<DocumentViewer documents={docs.slice(0, 1)} compare />);
    expect(screen.queryByRole("button", { name: "Compare side by side" })).toBeNull();
    rerender(<DocumentViewer documents={docs} />);
    expect(screen.queryByRole("button", { name: "Compare side by side" })).toBeNull();
  });
});
