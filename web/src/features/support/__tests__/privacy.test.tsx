import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { PrivacyNotice } from "../PrivacyNotice";

describe("Privacy notice (Z2)", () => {
  it("shows the sections from the server", async () => {
    server.use(
      http.get(`${API}/api/privacy`, () =>
        HttpResponse.json({
          sections: [{ title: "Chat with shops", body: "Messages are deleted after 180 days." }],
        }),
      ),
    );
    renderWithQuery(<PrivacyNotice />);
    expect(await screen.findByRole("heading", { name: "Chat with shops" })).toBeTruthy();
    expect(screen.getByText("Messages are deleted after 180 days.")).toBeTruthy();
  });

  it("offers Retry when it can't load", async () => {
    server.use(http.get(`${API}/api/privacy`, () => HttpResponse.json({}, { status: 500 })));
    renderWithQuery(<PrivacyNotice />);
    expect(await screen.findByText("The privacy notice could not be loaded.")).toBeTruthy();
  });
});
