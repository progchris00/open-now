import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { SupportChat } from "../SupportChat";

describe("photos in Openow support (UI18-3)", () => {
  it("shows a photo message, attaches one with a preview, sends it as a form", async () => {
    let sent: string | null = null;
    server.use(
      http.get(`${API}/api/support-chat`, () =>
        HttpResponse.json({
          id: 1,
          read_only: false,
          messages: [{ id: 7, side: "admin", author: "Openow", body: "", created_at: "2026-12-13T09:00:00+08:00", photo_url: "/api/support-photos/7" }],
        }),
      ),
      http.post(`${API}/api/support-chat`, async ({ request }) => {
        expect(request.headers.get("content-type")).toMatch(/^multipart\/form-data/);
        sent = await request.text();
        return HttpResponse.json({ id: 8, side: "party", author: "Kape", body: "", created_at: "2026-12-13T09:01:00+08:00", photo_url: "/api/support-photos/8" }, { status: 201 });
      }),
    );
    const user = userEvent.setup({ applyAccept: false });
    renderWithQuery(<SupportChat />);
    const img = await screen.findByRole("img", { name: "Photo from Openow" });
    expect(img.getAttribute("src")).toBe("/api/support-photos/7");

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["x"], "notes.txt", { type: "text/plain" }));
    expect(screen.getByRole("alert").textContent).toMatch(/JPEG, PNG or WebP/);

    await user.upload(input, new File(["jpeg"], "permit.jpg", { type: "image/jpeg" }));
    expect(screen.getByRole("img", { name: "Photo to send: permit.jpg" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toContain('name="photo"');
    expect(sent).toContain("jpeg");
    await waitFor(() => expect(screen.queryByRole("img", { name: /Photo to send/ })).toBeNull());
  });
});
