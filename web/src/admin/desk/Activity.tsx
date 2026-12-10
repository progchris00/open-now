"use client";

/**
 * UI6-3 Recent activity, as the dashboard's right rail: each item has an icon
 * for the kind of action, the phone of whoever did it, what was done, and when
 * (Manila time).
 */
import {
  Bike,
  Circle,
  MapPin,
  MapPinOff,
  MessageSquare,
  Package,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { useAudit } from "@/api/admin";
import { formatValue } from "@/features/admin/settings/catalog";
import { useState } from "react";
import { cn } from "@/lib/cn";

import { changedKeys, groupOf, type Group, KINDS, phrase } from "../audit/words";
import { Drawer } from "../ui/drawer";
import { formatPhone } from "../ui/phone";
import { Skeleton } from "../ui/states";

export { formatPhone, groupOf, phrase };

export const ACTIVITY_ITEMS = 15;

const LOOK: Record<Group, { icon: LucideIcon; tint: string }> = {
  shop: { icon: Store, tint: "bg-ad-green/12 text-ad-green" },
  rider: { icon: Bike, tint: "bg-ad-blue/12 text-ad-blue" },
  order: { icon: Package, tint: "bg-ad-amber/15 text-ad-amber-ink" },
  area: { icon: MapPin, tint: "bg-ad-green/12 text-ad-green" },
  "area-paused": { icon: MapPinOff, tint: "bg-ad-red/12 text-ad-red" },
  money: { icon: Wallet, tint: "bg-ad-ink/8 text-ad-ink" },
  setting: { icon: SlidersHorizontal, tint: "bg-ad-ink/6 text-ad-muted" },
  security: { icon: ShieldCheck, tint: "bg-ad-ink/6 text-ad-muted" },
  talk: { icon: MessageSquare, tint: "bg-ad-blue/12 text-ad-blue" },
  other: { icon: Circle, tint: "bg-ad-ink/6 text-ad-muted" },
};

const ZONE = "Asia/Manila";
const day = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(t);
const clock = (t: number) => new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" }).format(t);

/** "2:14 PM" today, "Yesterday, 2:14 PM", else "Dec 8, 2:14 PM" (Manila). */
export function whenLabel(iso: string, now: number): string {
  const t = Date.parse(iso);
  if (day(t) === day(now)) return clock(t);
  if (day(t) === day(now - 86_400_000)) return `Yesterday, ${clock(t)}`;
  const date = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, month: "short", day: "numeric" }).format(t);
  return `${date}, ${clock(t)}`;
}

type Row = {
  id: number;
  what: string;
  target_type: string;
  target_id: string;
  target_label?: string | null;
  before?: unknown;
  after?: unknown;
  who_label?: string;
  who_phone?: string | null;
  when: string;
};

const show = (value: unknown) =>
  value === undefined || value === null || value === "" ? "empty" : typeof value === "object" ? JSON.stringify(value) : String(value);
const fullWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });

function Item({ row, now, onOpen }: { row: Row; now: number; onOpen: () => void }) {
  const group = groupOf(row.what);
  const { icon: Icon, tint } = LOOK[group];
  const text = phrase(row);
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full gap-3 rounded-lg py-3 text-left hover:bg-ad-raised">
        <span data-group={group} className={cn("grid size-8 shrink-0 place-content-center rounded-full", tint)}>
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex items-baseline justify-between gap-2">
            <span className="ad-num truncate text-sm font-semibold">{formatPhone(row.who_phone)}</span>
            <time dateTime={row.when} className="ad-num shrink-0 text-xs text-ad-muted">
              {whenLabel(row.when, now)}
            </time>
          </span>
          <span className="truncate text-sm text-ad-muted" title={text}>
            {text}
          </span>
        </span>
      </button>
    </li>
  );
}

function Details({ row, onClose }: { row: Row; onClose: () => void }) {
  const changes = row.before === null && row.after === null ? [] : changedKeys(row.before, row.after);
  const setting = row.what === "setting.value";
  return (
    <Drawer title={phrase(row)} onClose={onClose}>
      <div className="grid gap-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-ad-muted">Who</dt>
          <dd className="ad-num">
            {formatPhone(row.who_phone)}
            {row.who_phone && row.who_label ? ` (${row.who_label})` : ""}
          </dd>
          <dt className="text-ad-muted">When</dt>
          <dd>{fullWhen(row.when)}</dd>
          <dt className="text-ad-muted">What</dt>
          <dd>{phrase(row)}</dd>
        </dl>
        {changes.length > 0 && (
          <table className="w-full text-sm">
            <caption className="sr-only">What changed</caption>
            <thead className="text-left text-ad-muted">
              <tr>
                <th scope="col" className="py-1 pr-2">Field</th>
                <th scope="col" className="py-1 pr-2">Before</th>
                <th scope="col" className="py-1">After</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((change) => (
                <tr key={change.key} className="border-t border-ad-line align-top">
                  <th scope="row" className="py-1.5 pr-2 text-left font-medium">{change.key}</th>
                  <td className="py-1.5 pr-2 break-all text-ad-red">
                    {setting ? formatValue(row.target_id, change.before) : show(change.before)}
                  </td>
                  <td className="py-1.5 break-all text-ad-green">
                    {setting ? formatValue(row.target_id, change.after) : show(change.after)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <details className="rounded-lg border border-ad-line px-3 py-2 text-sm">
          <summary className="cursor-pointer text-ad-muted">Technical details</summary>
          <p className="mt-2 font-mono text-xs">
            {row.target_type} #{row.target_id}
          </p>
          <p className="font-mono text-xs text-ad-muted">{row.what}</p>
        </details>
        <Link href={`/admin/audit?open=audit-${row.id}`} className="text-sm font-semibold text-ad-green hover:underline">
          Open the audit log entry
        </Link>
      </div>
    </Drawer>
  );
}

const FILTER_KEY = "openow.admin.activity";
function savedKind(): string {
  try {
    const saved = globalThis.localStorage?.getItem(FILTER_KEY) ?? "all";
    return KINDS.some((k) => k.value === saved) ? saved : "all";
  } catch {
    return "all";
  }
}

export function Activity({ className }: { className?: string }) {
  const [kind, setKindState] = useState(savedKind);
  const [openId, setOpenId] = useState<number | null>(null);
  const audit = useAudit("", true, { group: kind, limit: ACTIVITY_ITEMS });
  const now = audit.dataUpdatedAt;
  const rows = (audit.data?.slice(0, ACTIVITY_ITEMS) ?? []) as Row[];
  const open = rows.find((row) => row.id === openId);
  const setKind = (next: string) => {
    setKindState(next);
    try {
      localStorage.setItem(FILTER_KEY, next);
    } catch {
      // Private mode: kept for this tab only.
    }
  };
  return (
    <aside
      aria-labelledby="activity"
      className={cn("flex flex-col rounded-xl border border-ad-line bg-ad-surface", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ad-line px-4 py-2.5">
        <h2 id="activity" className="text-[17px] font-bold">
          Recent activity
        </h2>
        <label className="flex items-center gap-2 text-sm text-ad-muted">
          Show
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="ad-select min-h-8 appearance-none rounded-md border border-ad-line bg-ad-surface py-1 pr-8 pl-2 text-sm text-ad-ink"
          >
            {KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.value === "all" ? "All" : k.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {/* Focusable so keyboard users can scroll it (axe: scrollable-region-focusable). */}
      <div tabIndex={0} role="region" aria-label="Activity list" className="min-h-0 flex-1 overflow-y-auto px-2">
        {audit.isPending && <Skeleton label="Loading activity" lines={6} className="px-2 py-3" />}
        {audit.isError && <p className="px-2 py-3 text-ad-muted">Activity could not be loaded.</p>}
        {audit.data && rows.length === 0 && <p className="px-2 py-3 text-ad-muted">Nothing recorded yet.</p>}
        {rows.length > 0 && (
          <ol className="divide-y divide-ad-line [&_button]:px-2">
            {rows.map((row) => (
              <Item key={row.id} row={row} now={now} onOpen={() => setOpenId(row.id)} />
            ))}
          </ol>
        )}
      </div>
      <Link
        href="/admin/audit"
        className="border-t border-ad-line px-4 py-3 text-sm font-semibold text-ad-green hover:underline"
      >
        Full audit log
      </Link>
      {open && <Details row={open} onClose={() => setOpenId(null)} />}
    </aside>
  );
}
