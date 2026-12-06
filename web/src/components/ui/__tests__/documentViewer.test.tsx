import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DocumentViewer } from "../document-viewer";

const DOCS = [
  { src: "/api/admin/shops/1/id-photo", label: "Owner's ID" },
  { src: "/api/admin/riders/2/photos/license", label: "Rider license" },
];

describe("DocumentViewer (A5)", () => {
  it("opens a document large, not cropped, and moves to the next", () => {
    render(<DocumentViewer documents={DOCS} />);
    fireEvent.click(screen.getByRole("button", { name: "Open Owner's ID" }));

    const dialog = screen.getByRole("dialog", { name: "Owner's ID" });
    const picture = screen.getByRole("img", { name: "Owner's ID" });
    expect(dialog).toBeTruthy();
    expect(picture.className).toContain("object-contain");

    fireEvent.click(screen.getByRole("button", { name: "Next document" }));
    expect(screen.getByRole("dialog", { name: "Rider license" })).toBeTruthy();
  });

  it("zooms and rotates", () => {
    render(<DocumentViewer documents={DOCS} />);
    fireEvent.click(screen.getByRole("button", { name: "Open Owner's ID" }));
    const picture = screen.getByRole("img", { name: "Owner's ID" });

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Rotate" }));
    expect(picture.className).toContain("scale-150");
    expect(picture.className).toContain("rotate-90");
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(picture.className).toContain("scale-100");
  });

  it("Escape closes it", () => {
    const onOpen = vi.fn();
    render(<DocumentViewer documents={DOCS} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: "Open Rider license" }));
    expect(onOpen).toHaveBeenCalledWith(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
