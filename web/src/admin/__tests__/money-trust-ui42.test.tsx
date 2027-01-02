import { fireEvent, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RecentDecisions } from "../ui/RecentDecisions";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(Date.now());
let asked: URLSearchParams[] = [];

function serve(rows: object[]) {
  server.use(
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return HttpResponse.json(rows);
    }),
  );
}

beforeEach(() => {
  asked = [];
});

describe("RecentDecisions: by whom and when (UI42-4)", () => {
  it("a line per decision with its verb, who (a bare number as a phone) and the time", async () => {
    serve([
      { id: 2, what: "bill.payment_recorded", target_type: "bill", target_id: "7", target_label: "Kape Kalibo", who_label: "Ana", when: `${today}T10:42:00+08:00` },
      { id: 1, what: "bill.payment_recorded", target_type: "bill", target_id: "8", target_label: null, who_label: "+639171234567", when: `${today}T08:00:00+08:00` },
    ]);
    renderWithQuery(
      <RecentDecisions title="Payments recorded recently" what={["bill.payment_recorded"]} verb={{ "bill.payment_recorded": "payment recorded" }} empty="No payments recorded yet." />,
    );
    // UI43-8: a button that opens the list in a side pane; nothing loads until then.
    expect(asked).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Payments recorded recently" }));
    const region = await screen.findByRole("dialog", { name: "Payments recorded recently" });
    const items = await within(region).findAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      "Kape Kalibo payment recorded by Ana, 10:42 AM",
      "#8 payment recorded by +63 917 123 4567, 8:00 AM",
    ]);
    expect(asked[0].get("what")).toBe("bill.payment_recorded");
    expect(asked[0].get("limit")).toBe("10");
  });

  it("empty and error say so", async () => {
    serve([]);
    const view = renderWithQuery(<RecentDecisions title="Resolved recently" what={["complaint.resolved"]} verb={{}} empty="Nothing resolved yet." />);
    fireEvent.click(screen.getByRole("button", { name: "Resolved recently" }));
    expect(await screen.findByText("Nothing resolved yet.")).toBeTruthy();
    view.unmount();
    server.use(http.get(`${API}/api/admin/audit`, () => HttpResponse.json({}, { status: 500 })));
    renderWithQuery(<RecentDecisions title="Resolved recently" what={["complaint.resolved"]} verb={{}} empty="Nothing resolved yet." />);
    fireEvent.click(screen.getByRole("button", { name: "Resolved recently" }));
    expect(await screen.findByText("Recent decisions could not be loaded.")).toBeTruthy();
  });
});
