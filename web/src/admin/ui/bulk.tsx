"use client";

/**
 * UI31-5: bulk actions. The existing one-at-a-time endpoints, at most 3 at a
 * time; every success is audited on its own as before. What failed stays
 * picked, with its reason, so it can be retried.
 */
import { X } from "lucide-react";
import { useState } from "react";

import { ApiError, errorMessage } from "@/api/client";

import { IconButton } from "./button";

export const BULK_MAX = 50;

export type BulkResult<T> = { ok: T[]; failed: { item: T; reason: string }[] };

export async function runBulk<T>(items: T[], run: (item: T) => Promise<unknown>, at = 3): Promise<BulkResult<T>> {
  const result: BulkResult<T> = { ok: [], failed: [] };
  const done = new Map<T, string | null>();
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      try {
        await run(item);
        done.set(item, null);
      } catch (error) {
        done.set(item, error instanceof ApiError ? errorMessage(error, "It didn't go through.") : error instanceof Error ? error.message : "It didn't go through.");
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(at, items.length) }, worker));
  for (const item of items) {
    const reason = done.get(item);
    if (reason === null) result.ok.push(item);
    else result.failed.push({ item, reason: reason ?? "It didn't go through." });
  }
  return result;
}

/** Picked ids, capped at BULK_MAX. */
export function usePicked() {
  const [picked, setPicked] = useState<number[]>([]);
  const toggle = (id: number) =>
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length >= BULK_MAX ? now : [...now, id]));
  return { picked, setPicked, toggle, has: (id: number) => picked.includes(id), clear: () => setPicked([]) };
}

export function BulkBar({ count, children, onClear, summary }: { count: number; children: React.ReactNode; onClear: () => void; summary?: React.ReactNode }) {
  if (!count && !summary) return null;
  return (
    <section
      aria-label={count ? `${count} picked` : "Bulk result"}
      className="sticky bottom-3 z-20 grid gap-2 rounded-xl border border-ad-line bg-ad-surface p-3 shadow-lg"
    >
      {summary && (
        <div role="status" className="text-sm">
          {summary}
        </div>
      )}
      {count > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{count} picked</span>
          {count >= BULK_MAX && <span className="text-sm text-ad-muted">(at most {BULK_MAX})</span>}
          <span className="flex-1" />
          {children}
          <IconButton label="Clear" onClick={onClear}>
            <X aria-hidden="true" className="size-5" />
          </IconButton>
        </div>
      )}
    </section>
  );
}

export function BulkSummary<T>({ result, verb, name }: { result: BulkResult<T>; verb: string; name: (item: T) => string }) {
  return (
    <>
      <p className="font-semibold">
        {result.ok.length} {verb}
        {result.failed.length ? `, ${result.failed.length} failed` : ""}
      </p>
      {result.failed.length > 0 && (
        <ul className="text-ad-red">
          {result.failed.map((f, i) => (
            <li key={i}>
              {name(f.item)}: {f.reason}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

