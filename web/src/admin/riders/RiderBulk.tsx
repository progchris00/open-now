"use client";

/**
 * UI37-4: act on several riders at once: Pause (one reason and hold for all),
 * Restore, Text to settle cash. Each runs the one-rider endpoint, so the
 * server checks every rider on its own; what failed stays picked with its
 * reason. Each rider's call carries an Idempotency-Key, and the bar locks
 * while sending. Disable is never a bulk action.
 */
import { useState } from "react";

import { useRiderSettle, useSetRiderStatus } from "@/api/admin";

import { HOLD_LENGTHS, HOLD_REASONS } from "../orders/OrdersDesk";
import { useCan } from "../shell/useRole";
import { BulkBar, type BulkResult, BulkSummary, runBulk } from "../ui/bulk";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { RESTORED_REASON } from "../ui/restore";

export const RIDER_REASONS = ["Documents expired", "Customer complaints", "Cash not handed over", "Rider asked", "Back to work", "Other"];

type Picked = { id: number; name: string; status?: string };
type Done = { result: BulkResult<number>; verb: string };

/** Whether this admin has any bulk action on riders (and so gets checkboxes). */
export function useRiderBulkAllowed() {
  const status = useCan("operations", "approvals");
  const settle = useCan("money", "operations");
  return { status, settle, any: status || settle };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function RiderBulkBar({ picked, onClear, onFailed }: { picked: Picked[]; onClear: () => void; onFailed: (ids: number[]) => void }) {
  const allowed = useRiderBulkAllowed();
  const setStatus = useSetRiderStatus();
  const settle = useRiderSettle();
  const confirm = useAdminConfirm();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const names = new Map(picked.map((p) => [p.id, p.name]));
  const ids = picked.map((p) => p.id);
  const list = picked.map((p) => p.name).join(", ");

  const run = async (verb: string, call: (id: number, key: string) => Promise<unknown>) => {
    const batch = `bulk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    setBusy(true);
    try {
      const result = await runBulk(ids, (id) => call(id, `${batch}-${id}`));
      setDone({ result, verb });
      onFailed(result.failed.map((f) => f.item));
    } finally {
      setBusy(false);
    }
  };

  const pause = async () => {
    let hold = "2h";
    const answer = await confirm({
      title: `Pause ${plural(ids.length, "rider")}?`,
      body: (
        <div className="grid gap-2">
          <p className="text-sm">{list}</p>
          <label className="grid gap-1 text-sm font-semibold">
            How long
            <select
              defaultValue="2h"
              onChange={(e) => {
                hold = e.target.value;
              }}
              className="ad-select min-h-10 w-56 appearance-none rounded-lg border border-ad-line bg-ad-surface pr-10 pl-3 font-normal"
            >
              {HOLD_LENGTHS.map((h) => (
                <option key={h.value} value={h.value}>
                  {h.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ),
      confirmLabel: `Pause ${ids.length}`,
      danger: true,
      reasons: HOLD_REASONS,
    });
    if (!answer.ok || !answer.reason) return;
    const reason = answer.reason;
    await run("paused", (id, key) => setStatus.mutateAsync({ id, status: "paused", reason, hold: hold as "2h", key }));
  };

  // UI58: a plain confirmation; "Unpause" when every picked rider is paused.
  const back = picked.every((p) => p.status === "paused")
    ? "Unpause"
    : picked.every((p) => p.status === "disabled")
      ? "Restore"
      : "Unpause or restore";
  const restore = async () => {
    const answer = await confirm({
      title: `${back} ${plural(ids.length, "rider")}?`,
      body: `${list}. They can go online again.`,
      confirmLabel: `${back} ${ids.length}`,
    });
    if (!answer.ok) return;
    await run("restored", (id, key) => setStatus.mutateAsync({ id, status: "approved", reason: RESTORED_REASON, key }));
  };

  const text = async () => {
    const answer = await confirm({
      title: `Text ${plural(ids.length, "rider")} to settle cash?`,
      body: `${list}. Each gets "Openow: please settle ₱X at the office today." with their own amount. A rider asked in the last 4 hours is skipped.`,
      confirmLabel: `Send ${plural(ids.length, "text")}`,
    });
    if (!answer.ok) return;
    await run("texted", (id, key) => settle.mutateAsync({ id, key }));
  };

  return (
    <BulkBar
      count={picked.length}
      onClear={() => {
        onClear();
        setDone(null);
      }}
      summary={done && <BulkSummary result={done.result} verb={done.verb} name={(id) => names.get(id) ?? `Rider ${id}`} />}
    >
      {allowed.status && (
        <>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void pause()}>
            Pause
          </Button>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void restore()}>
            {back}
          </Button>
        </>
      )}
      {allowed.settle && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => void text()}>
          Text to settle cash
        </Button>
      )}
    </BulkBar>
  );
}
