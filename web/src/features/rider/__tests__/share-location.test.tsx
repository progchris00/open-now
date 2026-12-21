import { act, renderHook } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";

import { SEND_EVERY_MS, useShareLocation } from "../useShareLocation";

function fakeGeo() {
  let success: PositionCallback | null = null;
  let failure: PositionErrorCallback | null = null;
  const geo = {
    watchPosition: vi.fn((ok: PositionCallback, bad?: PositionErrorCallback | null) => {
      success = ok;
      failure = bad ?? null;
      return 3;
    }),
    clearWatch: vi.fn(),
    getCurrentPosition: vi.fn(),
  } as unknown as Geolocation;
  return {
    geo,
    fix: (latitude: number, longitude: number, accuracy = 20, timestamp = Date.now()) =>
      success!({ coords: { latitude, longitude, accuracy }, timestamp } as GeolocationPosition),
    deny: () => failure!({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError),
  };
}

let sent: unknown[] = [];
beforeEach(() => {
  sent = [];
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  server.use(
    http.post(`${API}/api/rider/location`, async ({ request }) => {
      sent.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

describe("sharing the rider's position (UI10-8)", () => {
  it("only while online; at most every 30 s; poor fixes are not sent", async () => {
    const fake = fakeGeo();
    const { rerender, unmount } = renderHook(({ online }) => useShareLocation(online, fake.geo), { initialProps: { online: false } });
    expect(fake.geo.watchPosition).not.toHaveBeenCalled();
    rerender({ online: true });
    expect(fake.geo.watchPosition).toHaveBeenCalledOnce();
    const t = Date.now();
    act(() => fake.fix(11.7, 122.36, 20, t));
    act(() => fake.fix(11.71, 122.36, 20, t + 5_000));
    act(() => fake.fix(11.72, 122.36, 900, t + SEND_EVERY_MS + 1));
    act(() => fake.fix(11.73, 122.36, 20, t + SEND_EVERY_MS + 2));
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[0]).toEqual({ lat: 11.7, lng: 122.36, accuracy: 20 });
    expect(sent[1]).toEqual({ lat: 11.73, lng: 122.36, accuracy: 20 });
    rerender({ online: false });
    expect(fake.geo.clearWatch).toHaveBeenCalledWith(3);
    unmount();
  });

  it("a refusal is reported", () => {
    const fake = fakeGeo();
    const { result } = renderHook(() => useShareLocation(true, fake.geo));
    act(() => fake.deny());
    expect(result.current.denied).toBe(true);
  });
});
