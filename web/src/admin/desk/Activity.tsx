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
import { auditAction, describeKey, formatValue } from "@/features/admin/settings/catalog";
import { cn } from "@/lib/cn";

import { Skeleton } from "../ui/states";

export const ACTIVITY_ITEMS = 15;

type Group = "shop" | "rider" | "order" | "area" | "area-paused" | "money" | "setting" | "security" | "talk" | "other";

const PREFIX: [string, Group][] = [
  ["area.paused", "area-paused"],
  ["shop.", "shop"],
  ["product.", "shop"],
  ["rider.", "rider"],
  ["order.", "order"],
  ["area.", "area"],
  ["bill.", "money"],
  ["cash.", "money"],
  ["payment.", "money"],
  ["setting.", "setting"],
  ["admin.", "security"],
  ["account.", "security"],
  ["number.", "security"],
  ["complaint.", "talk"],
  ["chat.", "talk"],
  ["review.", "talk"],
];

export function groupOf(what: string): Group {
  return PREFIX.find(([prefix]) => what.startsWith(prefix))?.[1] ?? "other";
}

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

/** "+639175550142" → "+63 917 555 0142"; anything else as given; none → "System". */
export function formatPhone(raw: string | null | undefined): string {
  if (!raw) return "System";
  const m = /^\+63(\d{3})(\d{3})(\d{4})$/.exec(raw);
  return m ? `+63 ${m[1]} ${m[2]} ${m[3]}` : raw;
}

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
  before?: unknown;
  after?: unknown;
  who_phone?: string | null;
  when: string;
};

function describe(row: Row): string {
  if (row.what === "setting.value") {
    return `${describeKey(row.target_id).label}: ${formatValue(row.target_id, row.before)} to ${formatValue(row.target_id, row.after)}`;
  }
  return `${auditAction(row.what)}, ${row.target_type} #${row.target_id}`;
}

function Item({ row, now }: { row: Row; now: number }) {
  const group = groupOf(row.what);
  const { icon: Icon, tint } = LOOK[group];
  const text = describe(row);
  return (
    <li className="flex gap-3 py-3">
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
    </li>
  );
}

export function Activity({ className }: { className?: string }) {
  const audit = useAudit("", true);
  const now = audit.dataUpdatedAt;
  const rows = (audit.data?.slice(0, ACTIVITY_ITEMS) ?? []) as Row[];
  return (
    <aside
      aria-labelledby="activity"
      className={cn("flex flex-col rounded-xl border border-ad-line bg-ad-surface", className)}
    >
      <h2 id="activity" className="border-b border-ad-line px-4 py-3 text-[17px] font-bold">
        Recent activity
      </h2>
      {/* Focusable so keyboard users can scroll it (axe: scrollable-region-focusable). */}
      <div tabIndex={0} role="region" aria-label="Activity list" className="min-h-0 flex-1 overflow-y-auto px-4">
        {audit.isPending && <Skeleton label="Loading activity" lines={6} className="py-3" />}
        {audit.isError && <p className="py-3 text-ad-muted">Activity could not be loaded.</p>}
        {audit.data && rows.length === 0 && <p className="py-3 text-ad-muted">Nothing recorded yet.</p>}
        {rows.length > 0 && (
          <ol className="divide-y divide-ad-line">
            {rows.map((row) => (
              <Item key={row.id} row={row} now={now} />
            ))}
          </ol>
        )}
      </div>
      <Link
        href="/admin/settings?tab=audit"
        className="border-t border-ad-line px-4 py-3 text-sm font-semibold text-ad-green hover:underline"
      >
        Full audit log
      </Link>
    </aside>
  );
}
