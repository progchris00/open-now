import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ProfileDesk } from "../profile/ProfileDesk";

describe("profile page (UI7-1)", () => {
  it("shows the admin's name, mobile and role, read-only", async () => {
    server.use(
      http.get(`${API}/api/auth/me`, () =>
        HttpResponse.json({ role: "admin", mobile: "+639171234567", name: "Ana Reyes", status: "active" }),
      ),
    );
    renderWithQuery(<AdminRoot><ProfileDesk /></AdminRoot>);
    expect(screen.getByRole("heading", { level: 1, name: "Profile" })).toBeTruthy();
    expect(await screen.findByText("Ana Reyes")).toBeTruthy();
    expect(screen.getByText("+63 917 123 4567")).toBeTruthy();
    expect(screen.getByText("Admin")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
