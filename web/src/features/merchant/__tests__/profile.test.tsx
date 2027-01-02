import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ProgressChart } from "../ProgressChart";

const API = "http://localhost:3000";

describe("ProgressChart (M6)", () => {
  it("shows the percent, the count and links to what is missing", async () => {
    server.use(
      http.get(`${API}/api/merchant/profile/progress`, () =>
        HttpResponse.json({
          percent: 50,
          done: 1,
          total: 2,
          items: [
            { key: "name", label: "Shop name", done: true, required: true, link: "/merchant/profile" },
            { key: "hours", label: "Store hours", done: false, required: true, link: "/merchant/hours" },
          ],
        }),
      ),
    );
    renderWithQuery(<ProgressChart />);

    expect(await screen.findByRole("img", { name: "50% complete" })).toBeTruthy();
    expect(screen.getByText("1 of 2 done")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Fix" }).getAttribute("href")).toBe("/merchant/hours");
    expect(screen.getByText("· required")).toBeTruthy();
  });
});
