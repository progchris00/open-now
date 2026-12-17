import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LIVE_KEYS, LiveUpdates, liveState } from "../live";

class FakeSource {
  static last: FakeSource | null = null;
  url: string;
  withCredentials: boolean;
  listeners: Record<string, ((e: MessageEvent) => void)[]> = {};
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor(url: string, init?: EventSourceInit) {
    this.url = url;
    this.withCredentials = Boolean(init?.withCredentials);
    FakeSource.last = this;
  }
  addEventListener(kind: string, fn: (e: MessageEvent) => void) {
    (this.listeners[kind] ??= []).push(fn);
  }
  emit(kind: string) {
    this.listeners[kind]?.forEach((fn) => fn(new MessageEvent(kind, { data: "{}" })));
  }
  close() {
    this.closed = true;
  }
}

beforeEach(() => vi.stubGlobal("EventSource", FakeSource));
afterEach(() => vi.unstubAllGlobals());

describe("instant updates (UI18-4)", () => {
  it("opens one stream when signed in, refreshes what changed, closes on sign-out", () => {
    const client = new QueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <LiveUpdates signedIn />
      </QueryClientProvider>,
    );
    const source = FakeSource.last!;
    expect(source.url).toBe("/api/events");
    act(() => source.onopen?.());
    expect(liveState()).toBe(true);
    act(() => source.emit("inbox"));
    for (const key of LIVE_KEYS.inbox) expect(spy).toHaveBeenCalledWith({ queryKey: [key] });
    act(() => source.emit("notification"));
    expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications-unread"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["shop-orders"] });
    // UI20-3: admins' pages.
    act(() => source.emit("orders"));
    expect(spy).toHaveBeenCalledWith({ queryKey: ["admin-orders-table"] });
    act(() => source.emit("checkins"));
    expect(spy).toHaveBeenCalledWith({ queryKey: ["admin-shops-today"] });
    act(() => source.emit("approvals"));
    expect(spy).toHaveBeenCalledWith({ queryKey: ["admin-counts"] });
    act(() => source.onerror?.());
    expect(liveState()).toBe(false);
    rerender(
      <QueryClientProvider client={client}>
        <LiveUpdates signedIn={false} />
      </QueryClientProvider>,
    );
    expect(source.closed).toBe(true);
  });

  it("does nothing where EventSource is missing", () => {
    vi.stubGlobal("EventSource", undefined);
    expect(() =>
      render(
        <QueryClientProvider client={new QueryClient()}>
          <LiveUpdates signedIn />
        </QueryClientProvider>,
      ),
    ).not.toThrow();
  });
});

describe("UI31-3: new activity refreshes Needs you and the activity lists", () => {
  it("maps activity to the audit, counts and complaints queries", () => {
    expect(LIVE_KEYS.activity).toEqual(expect.arrayContaining(["admin-audit", "admin-counts", "admin-complaints"]));
  });
});
