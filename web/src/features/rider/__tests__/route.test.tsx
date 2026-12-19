import { act, renderHook, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Task } from "@/api/rider";
import type { MapRoute, PinsDriver } from "@/components/map/TaskMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { kmFromLine, RiderRoute } from "../RiderRoute";
import { useRiderPosition } from "../useRiderPosition";

const TASK = {
  id: 42, status: "ready", shop_name: "Lola's Kitchen", shop_street: "Rizal St.",
  shop_barangay: "Poblacion", shop_landmark: "Near the plaza", shop_lat: 11.7, shop_lng: 122.36,
  items: [], pickup_amount: "540.00", delivery_fee: "59.00", total: "599.00", bill: "1000.00",
  change: "401.00", senior_pwd: false, customer_name: "Juan", customer_mobile: "+639171234567",
  barangay: "Mabini", street: "12 Rizal St.", landmark: "Blue gate", delivery_note: "",
  drop_lat: 11.71, drop_lng: 122.37,
} as unknown as Task;

const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };
const ROAD = { enabled: true, available: true, line: [[122.35, 11.69], [122.36, 11.7]], distance_km: "1.8", minutes: 7, reason: "" };

let asked: URLSearchParams[] = [];
let answer: Record<string, unknown> = ROAD;

function fakeDriver() {
  const shown: { route: MapRoute | null }[] = [];
  const recenter = vi.fn();
  const driver: PinsDriver = {
    mount(options) {
      queueMicrotask(options.onReady);
      return { destroy: () => undefined, show: (route) => shown.push({ route }), recenter };
    },
  };
  return { driver, shown, recenter };
}

beforeEach(() => {
  asked = [];
  answer = ROAD;
  server.use(
    http.get(`${API}/api/rider/orders/42/route`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return HttpResponse.json(answer);
    }),
  );
});

const HERE = { latitude: 11.69, longitude: 122.35 };

describe("RiderRoute (RD1)", () => {
  it("draws the road to the shop with distance and minutes", async () => {
    const map = fakeDriver();
    renderWithQuery(<RiderRoute order={TASK} where={{ position: HERE, at: 1_000, denied: false }} driver={map.driver} config={CONFIG} />);
    expect(await screen.findByText("To the shop · 1.8 km · 7 min")).toBeTruthy();
    expect(asked[0].get("to")).toBe("shop");
    expect(asked[0].get("lat")).toBe("11.69");
    await vi.waitFor(() => expect(map.shown.at(-1)?.route?.available).toBe(true));
    screen.getByRole("button", { name: "Recenter" }).click();
    expect(map.recenter).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Report a map problem" }).getAttribute("href")).toContain("fixthemap");
  });

  it("goes to the customer after pickup", async () => {
    renderWithQuery(
      <RiderRoute order={{ ...TASK, status: "with_rider" } as Task} where={{ position: HERE, at: 1_000, denied: false }} config={CONFIG} driver={fakeDriver().driver} />,
    );
    expect(await screen.findByText(/To the customer/)).toBeTruthy();
    expect(asked[0].get("to")).toBe("customer");
  });

  it("no route: a straight line and follow the pin", async () => {
    answer = { ...ROAD, available: false, minutes: null, distance_km: "1.2", reason: "router_down" };
    renderWithQuery(<RiderRoute order={TASK} where={{ position: HERE, at: 1_000, denied: false }} config={CONFIG} driver={fakeDriver().driver} />);
    expect(await screen.findByText("Route not available, follow the pin.")).toBeTruthy();
    expect(screen.getByText(/1.2 km straight/)).toBeTruthy();
  });

  it("location off: says so; to the customer starts at the shop", async () => {
    answer = { ...ROAD, available: false, line: [[122.37, 11.71]], reason: "no_location" };
    renderWithQuery(<RiderRoute order={TASK} where={{ position: null, at: 0, denied: true }} config={CONFIG} driver={fakeDriver().driver} />);
    expect(await screen.findByText("Turn on location to see the route to the shop.")).toBeTruthy();
    expect(asked[0].get("lat")).toBeNull();
    expect(screen.queryByText(/follow the pin/)).toBeNull();
  });

  it("switched off: pins only", async () => {
    answer = { enabled: false, available: false, line: [], distance_km: "0.0", minutes: null, reason: "off" };
    renderWithQuery(<RiderRoute order={TASK} where={{ position: HERE, at: 1_000, denied: false }} config={CONFIG} driver={fakeDriver().driver} />);
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    await vi.waitFor(() => expect(screen.queryByText(/To the shop/)).toBeNull());
  });

  it("asks again when off the route, at most every 15 seconds", async () => {
    const map = fakeDriver();
    const view = renderWithQuery(<RiderRoute order={TASK} where={{ position: HERE, at: 1_000, denied: false }} config={CONFIG} driver={map.driver} />);
    await screen.findByText(/1.8 km/);
    const away = { latitude: 11.72, longitude: 122.4 };
    view.rerender(<RiderRoute order={TASK} where={{ position: away, at: 6_000, denied: false }} config={CONFIG} driver={map.driver} />);
    await act(async () => undefined);
    expect(asked).toHaveLength(1);
    view.rerender(<RiderRoute order={TASK} where={{ position: { ...away, latitude: 11.7201 }, at: 16_000, denied: false }} config={CONFIG} driver={map.driver} />);
    await vi.waitFor(() => expect(asked).toHaveLength(2));
    expect(asked[1].get("lat")).toBe("11.7201");
  });

  it("measures the distance to the line", () => {
    expect(kmFromLine({ latitude: 11.7, longitude: 122.36 }, [[122.36, 11.7]])).toBe(0);
    expect(kmFromLine({ latitude: 11.7, longitude: 122.37 }, [[122.36, 11.7]])).toBeGreaterThan(1);
  });
});

describe("useRiderPosition (RD1)", () => {
  function fakeGeo() {
    let success: PositionCallback | null = null;
    let failure: PositionErrorCallback | null = null;
    const geo = {
      watchPosition: vi.fn((ok: PositionCallback, bad?: PositionErrorCallback | null) => {
        success = ok;
        failure = bad ?? null;
        return 7;
      }),
      clearWatch: vi.fn(),
      getCurrentPosition: vi.fn(),
    } as unknown as Geolocation;
    return {
      geo,
      fix: (latitude: number, longitude: number) => success!({ coords: { latitude, longitude }, timestamp: 5 } as GeolocationPosition),
      deny: () => failure!({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError),
    };
  }

  it("watches only while visible and reports a denial", () => {
    const fake = fakeGeo();
    const { result, unmount } = renderHook(() => useRiderPosition(fake.geo));
    expect(fake.geo.watchPosition).toHaveBeenCalledOnce();
    act(() => fake.fix(11.7, 122.36));
    expect(result.current.position).toEqual({ latitude: 11.7, longitude: 122.36 });
    expect(result.current.at).toBe(5);

    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fake.geo.clearWatch).toHaveBeenCalledWith(7);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fake.geo.watchPosition).toHaveBeenCalledTimes(2);

    act(() => fake.deny());
    expect(result.current.denied).toBe(true);
    unmount();
    expect(fake.geo.clearWatch).toHaveBeenCalledTimes(2);
  });

  it("no geolocation at all counts as denied", () => {
    const { result } = renderHook(() => useRiderPosition(undefined));
    expect(result.current.denied).toBe(true);
  });
});
