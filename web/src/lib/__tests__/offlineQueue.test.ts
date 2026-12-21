import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { sendStep } from "@/api/rider";
import { API, server } from "@/test/msw";

import { createOfflineQueue, isNetworkError } from "../offline-queue";


type Item = { name: string };

function memory(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}

let storage: Storage;

beforeEach(() => {
  storage = memory();
});

describe("offline queue (S4-03.1)", () => {
  it("queues_when_offline", async () => {
    const send = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const queue = createOfflineQueue<Item>({ name: "test", storage, send });

    const result = await queue.run({ name: "Paid" });

    expect(result).toEqual({ queued: true });
    expect(queue.pending().map((entry) => entry.item.name)).toEqual(["Paid"]);
    // Saved on the phone: a new queue (after a reload) still has it.
    const reloaded = createOfflineQueue<Item>({ name: "test", storage, send });
    expect(reloaded.pending()).toHaveLength(1);
  });

  it("does not even try while the phone says it is offline", async () => {
    const send = vi.fn(async () => "sent");
    const queue = createOfflineQueue<Item>({ name: "test", storage, send, online: () => false });

    expect(await queue.run({ name: "Collected" })).toEqual({ queued: true });
    expect(send).not.toHaveBeenCalled();
  });

  it("replays_in_order", async () => {
    let offline = true;
    const sent: string[] = [];
    const send = vi.fn(async (item: Item) => {
      if (offline) throw new TypeError("Failed to fetch");
      sent.push(item.name);
      return "ok";
    });
    const queue = createOfflineQueue<Item>({ name: "test", storage, send });
    for (const name of ["Paid", "Collected", "Delivered"]) await queue.run({ name });

    offline = false;
    await Promise.all([queue.flush(), queue.flush()]);

    expect(sent).toEqual(["Paid", "Collected", "Delivered"]);
    expect(queue.pending()).toEqual([]);
  });

  it("keeps the same key for a retry and stops at the first network error", async () => {
    const keys: string[] = [];
    let fail = true;
    const send = vi.fn(async (_item: Item, key: string) => {
      keys.push(key);
      if (fail) throw new TypeError("Failed to fetch");
      return "ok";
    });
    const queue = createOfflineQueue<Item>({ name: "test", storage, send });
    await queue.run({ name: "Paid" });
    await queue.run({ name: "Collected" });
    await queue.flush();
    expect(queue.pending()).toHaveLength(2);

    fail = false;
    await queue.flush();

    expect(keys[0]).toBe(keys[2]);
    expect(new Set(keys).size).toBe(2);
  });

  it("drops a tap the server refused and reports it", async () => {
    const refused = vi.fn();
    const send = vi.fn(async () => {
      throw new Error("409");
    });
    const queue = createOfflineQueue<Item>({
      name: "test", storage, send, online: () => false, onRefused: refused,
    });
    await queue.run({ name: "Delivered" });

    await queue.flush({ force: true });

    expect(queue.pending()).toEqual([]);
    expect(refused).toHaveBeenCalledWith({ name: "Delivered" }, expect.any(Error));
  });

  it("tells listeners when the queue changes", async () => {
    const send = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const queue = createOfflineQueue<Item>({ name: "test", storage, send });
    const seen: number[] = [];
    const stop = queue.subscribe(() => seen.push(queue.pending().length));

    await queue.run({ name: "Paid" });
    stop();
    await queue.run({ name: "Collected" });

    expect(seen).toEqual([1]);
  });

  it("only network failures count as offline", () => {
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new Error("409"))).toBe(false);
  });

  it("idempotency_key_sent", async () => {
    const headers: (string | null)[] = [];
    server.use(
      http.post(`${API}/api/rider/orders/42/pickup`, ({ request }) => {
        headers.push(request.headers.get("Idempotency-Key"));
        return HttpResponse.json({ id: 42, status: "ready" });
      }),
    );

    await sendStep({ id: 42, step: "pickup" }, "tap-123");

    expect(headers).toEqual(["tap-123"]);
  });
});
