import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAreaStore } from "@/features/customer/area/store";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { Home } from "../Home";


vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const AREAS = [
  { id: 1, name: "Kalibo", province: "Aklan", paused: false, pause_reason: "" },
  { id: 2, name: "Pakil", province: "Laguna", paused: false, pause_reason: "" },
];
const CATEGORIES = [
  { id: 1, slug: "food", name: "Food", kind: "delivery" },
  { id: 2, slug: "services", name: "Services", kind: "service" },
];

function shop(id: number, name: string, open: boolean, category = "food") {
  return {
    id,
    name,
    category,
    barangay: "Poblacion",
    landmark: "Near the plaza",
    description: "",
    is_open: open,
    can_order: open,
    opens: "08:00",
    closes: "17:00",
    delivery_fee_estimate: "49.15",
  };
}

function areaShops(area = AREAS[0], shops = [shop(10, "Lola's", true), shop(11, "Closed Co", false)]) {
  return { area, shops };
}

beforeEach(() => {
  useAreaStore.setState({ areaId: null });
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)),
    http.get(`${API}/api/categories`, () => HttpResponse.json(CATEGORIES)),
    http.get(`${API}/api/shops`, () => HttpResponse.json(areaShops())),
  );
});

afterEach(() => {
  localStorage.clear();
});

describe("Home (C1)", () => {
  it("asks for the area on the first visit", async () => {
    renderWithQuery(<Home />);

    expect(
      await screen.findByRole("heading", { name: "Where are you?" }),
    ).toBeTruthy();
    expect(await screen.findByRole("button", { name: /Kalibo/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Pakil/ })).toBeTruthy();
  });

  it("remembers_area: the picked area is kept for the next visit", async () => {
    const user = userEvent.setup();
    const first = renderWithQuery(<Home />);

    await user.click(await screen.findByRole("button", { name: /Kalibo/ }));
    expect(await screen.findByText("Lola's")).toBeTruthy();
    expect(JSON.parse(localStorage.getItem("openow-area") ?? "{}").state.areaId).toBe(1);

    first.unmount();
    renderWithQuery(<Home />);
    expect(await screen.findByText("Lola's")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Where are you?" })).toBeNull();
  });

  it("lists open shops first with the fee estimate, then closed ones", async () => {
    useAreaStore.setState({ areaId: 1 });
    renderWithQuery(<Home />);

    const open = await screen.findByRole("region", { name: "Open now, delivers to you" });
    const closed = screen.getByRole("region", { name: "Closed today" });
    expect(within(open).getByText("Lola's")).toBeTruthy();
    expect(within(open).getByText(/₱49\.15 delivery/)).toBeTruthy();
    expect(within(closed).getByText("Closed Co")).toBeTruthy();
  });

  it("closed_shop_not_orderable: a closed shop is greyed with ordering off", async () => {
    useAreaStore.setState({ areaId: 1 });
    renderWithQuery(<Home />);

    const closed = await screen.findByRole("region", { name: "Closed today" });
    const card = within(closed).getByRole("link", { name: /Closed Co/ });
    expect(card.className).toContain("opacity-60");
    expect(within(card).getByText("Closed today, ordering off")).toBeTruthy();
    const openCard = screen.getByRole("link", { name: /Lola's/ });
    expect(openCard.getAttribute("href")).toBe("/shops/10");
  });

  it("filters by category", async () => {
    server.use(
      http.get(`${API}/api/shops`, () =>
        HttpResponse.json(
          areaShops(AREAS[0], [shop(10, "Lola's", true), shop(12, "Barber", true, "services")]),
        ),
      ),
    );
    useAreaStore.setState({ areaId: 1 });
    const user = userEvent.setup();
    renderWithQuery(<Home />);

    await screen.findByText("Barber");
    await user.click(screen.getAllByRole("button", { name: "Services" })[0]);

    expect(screen.queryByText("Lola's")).toBeNull();
    expect(screen.getByText("Barber")).toBeTruthy();
  });

  it("shows the paused-area notice", async () => {
    server.use(
      http.get(`${API}/api/shops`, () =>
        HttpResponse.json(
          areaShops({ ...AREAS[0], paused: true, pause_reason: "Typhoon signal 2" }, []),
        ),
      ),
    );
    useAreaStore.setState({ areaId: 1 });
    renderWithQuery(<Home />);

    const notice = await screen.findByRole("alert");
    expect(notice.textContent).toContain("Typhoon signal 2");
  });

  it("shows an empty state when the area has no shops yet", async () => {
    server.use(
      http.get(`${API}/api/shops`, () => HttpResponse.json(areaShops(AREAS[0], []))),
    );
    useAreaStore.setState({ areaId: 1 });
    renderWithQuery(<Home />);

    expect(await screen.findByText("No shops in this area yet.")).toBeTruthy();
  });

  it("shows an error with retry when the list fails", async () => {
    server.use(
      http.get(`${API}/api/shops`, () => HttpResponse.json({}, { status: 500 })),
    );
    useAreaStore.setState({ areaId: 1 });
    renderWithQuery(<Home />);

    expect(await screen.findByText("Shops could not be loaded.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("lets the customer change the area", async () => {
    useAreaStore.setState({ areaId: 1 });
    const user = userEvent.setup();
    renderWithQuery(<Home />);

    await user.click(await screen.findByRole("button", { name: "Change area: Kalibo" }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Where are you?" })).toBeTruthy(),
    );
  });

  it("forgets an area that no longer exists", async () => {
    server.use(
      http.get(`${API}/api/shops`, () => HttpResponse.json({}, { status: 404 })),
    );
    useAreaStore.setState({ areaId: 99 });
    renderWithQuery(<Home />);

    expect(await screen.findByRole("heading", { name: "Where are you?" })).toBeTruthy();
  });
});

describe("Home area from the phone's location (A3)", () => {
  it("Use my location picks the area that contains the phone", async () => {
    server.use(
      http.get(`${API}/api/areas/locate`, ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get("lat")).toBe("11.7");
        return HttpResponse.json(AREAS[1]);
      }),
    );
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (ok: (p: { coords: { latitude: number; longitude: number } }) => void) =>
          ok({ coords: { latitude: 11.7, longitude: 122.36 } }),
      },
    });
    renderWithQuery(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: "Use my location" }));

    await waitFor(() => expect(useAreaStore.getState().areaId).toBe(2));
  });

  it("says when Openow does not serve the place yet", async () => {
    server.use(
      http.get(`${API}/api/areas/locate`, () =>
        HttpResponse.json({ detail: "Not found." }, { status: 404 }),
      ),
    );
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (ok: (p: { coords: { latitude: number; longitude: number } }) => void) =>
          ok({ coords: { latitude: 0, longitude: 0 } }),
      },
    });
    renderWithQuery(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: "Use my location" }));

    expect(await screen.findByText(/doesn't deliver there yet/)).toBeTruthy();
  });
});
