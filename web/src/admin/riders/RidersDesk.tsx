"use client";

/**
 * UI15-7 Riders: every rider. Summary cards (all, approved, online now,
 * waiting approval, paused) filter the list; Location (where they live, or
 * their area) and a search narrow it; a row opens the rider's page.
 */
import { Banknote, Bike, CircleCheck, CirclePause, EyeOff, Hourglass, type LucideIcon, Radio } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { useRiderList } from "@/api/admin";

import { Badge, type Tone } from "../ui/badge";
import { Input } from "../ui/field";
import { LocationFilter, whereFrom, whereParams } from "../ui/LocationFilter";
import { Money } from "../ui/money";
import { PageHeader } from "../ui/page-header";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { SavedViews } from "../ui/SavedViews";
import { usePicked } from "../ui/bulk";
import { RiderBulkBar, useRiderBulkAllowed } from "./RiderBulk";

type Row = NonNullable<ReturnType<typeof useRiderList>["data"]>[number];

export const RIDER_STATUS: Record<string, [string, Tone]> = {
  approved: ["Approved", "green"],
  paused: ["Paused", "amber"],
  pending: ["Waiting approval", "blue"],
  disabled: ["Disabled", "neutral"],
};
const CARDS: { key: string; label: string; icon: LucideIcon; match: (r: Row) => boolean }[] = [
  { key: "", label: "All riders", icon: Bike, match: () => true },
  { key: "approved", label: "Approved", icon: CircleCheck, match: (r) => r.status === "approved" },
  {
    key: "online",
    label: "Online now",
    icon: Radio,
    match: (r) => Boolean(r.online) && r.status === "approved",
  },
  {
    key: "pending",
    label: "Waiting approval",
    icon: Hourglass,
    match: (r) => r.status === "pending",
  },
  { key: "paused", label: "Paused", icon: CirclePause, match: (r) => r.status === "paused" },
  // UI37-2: who needs attention (the server works out both flags).
  { key: "cash", label: "Holding a lot of cash", icon: Banknote, match: (r) => Boolean(r.cash_high) },
  { key: "not_seen", label: "Not seen in 7 days", icon: EyeOff, match: (r) => Boolean(r.not_seen) },
];

/** UI37-2: "Now" when online, else how long since the last location. */
export function lastSeen(at: string | null | undefined, online: boolean, now = Date.now()): string {
  if (online) return "Now";
  if (!at) return "Never";
  const minutes = Math.max(0, Math.floor((now - new Date(at).getTime()) / 60_000));
  if (minutes < 1) return "Now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function RidersDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const where = whereFrom(params);
  const show = params.get("show") ?? "";
  const [query, setQuery] = useState("");
  const riders = useRiderList(where);
  const bulk = useRiderBulkAllowed();
  const pick = usePicked();
  const go = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const rows = (riders.data ?? []).filter(
    (r) =>
      !query.trim() ||
      `${r.name} ${r.mobile} ${r.place_label}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const card = CARDS.find((c) => c.key === show) ?? CARDS[0];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const shown = rows.filter(card.match);
  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Rider",
      cell: (r) => <span className="font-semibold">{r.name || r.mobile}</span>,
      sortBy: (r) => r.name ?? "",
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <Badge tone={RIDER_STATUS[r.status ?? ""]?.[1] ?? "neutral"}>
          {RIDER_STATUS[r.status ?? ""]?.[0] ?? r.status}
        </Badge>
      ),
    },
    {
      // UI37-2: one column for "online now" and "last seen".
      key: "seen",
      header: "Seen",
      cell: (r) => {
        const online = Boolean(r.online) && r.status === "approved";
        return online ? (
          <Badge tone="green">Now</Badge>
        ) : (
          <span className="whitespace-nowrap text-ad-muted">{lastSeen(r.last_seen_at, false)}</span>
        );
      },
      sortBy: (r) => (r.online ? Number.MAX_SAFE_INTEGER : r.last_seen_at ? new Date(r.last_seen_at).getTime() : 0),
    },
    {
      key: "today",
      header: "Today",
      align: "right",
      cell: (r) => <span className="ad-num">{r.delivered_today ?? 0}</span>,
      sortBy: (r) => r.delivered_today ?? 0,
    },
    {
      key: "rating",
      header: "Rating",
      cell: (r) =>
        r.rating == null ? (
          <span className="text-ad-muted">—</span>
        ) : (
          <span className="ad-num whitespace-nowrap">{`${r.rating.toFixed(1)} ★ (${r.ratings})`}</span>
        ),
      sortBy: (r) => r.rating ?? -1,
    },
    {
      key: "area",
      header: "Area",
      cell: (r) => r.area_name,
      sortBy: (r) => r.area_name,
    },
    {
      key: "home",
      header: "Lives in",
      wide: true,
      cell: (r) => <span className="text-sm">{r.place_label || "—"}</span>,
    },
    {
      key: "cash",
      header: "Cash on hand",
      align: "right",
      cell: (r) => (
        <span className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
          {r.cash_high && <Badge tone="amber">High</Badge>}
          <Money value={r.cash_on_hand ?? "0"} />
        </span>
      ),
      sortBy: (r) => Number(r.cash_on_hand),
    },
  ];
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Riders"
        description="Every rider: who is online, where they work, what they earn and the cash they hold."
      />
      <StatTiles
        label="Riders at a glance"
        loading={!riders.data}
        columns={4}
        tiles={CARDS.map((c) => {
          const value = rows.filter(c.match).length;
          // UI37-2: the two "needs attention" tiles turn amber when not zero.
          const attention = (c.key === "cash" || c.key === "not_seen") && value > 0;
          return { key: c.key || "all", label: c.label, value, ...(attention ? { tone: "amber" as const } : {}) };
        })}
      />
      <FilterRail
        actions={<SavedViews page="riders" />}
        filters={
          <>
            <ShowFilter
              value={show}
              onChange={(value) => go({ show: value })}
              options={CARDS.map((c) => ({
                value: c.key,
                label: c.key ? c.label : "All",
                icon: c.icon,
                count: riders.data ? rows.filter(c.match).length : undefined,
              }))}
            />
          </>
        }
        // UI26: search · filter icon in one row; the location under the icon.
        search={<Input type="search" aria-label="Find a rider" placeholder="Name or number" value={query} onChange={(e) => setQuery(e.target.value)} />}
        active={where.area || where.province ? 1 : 0}
        bar={<LocationFilter where={where} onChange={(w) => go(whereParams(w))} />}
      >
        {riders.isPending ? (
          <Skeleton label="Loading riders" lines={6} />
        ) : riders.isError ? (
          <ErrorState
            message="Riders could not be loaded."
            onRetry={() => void riders.refetch()}
          />
        ) : (
          <Table
            caption="Riders"
            prefKey="riders"
            rows={shown}
            columns={columns}
            rowKey={(r) => r.id}
            rowLabel={(r) => r.name || r.mobile}
            // UI42-3: a rider going online, offline or on hold is highlighted once.
            rowVersion={(r) => `${r.status}|${r.online ? 1 : 0}`}
            onOpen={(r) => router.push(`/admin/riders/${r.id}`)}
            // UI37-4: checkboxes only when this admin has a bulk action.
            {...(bulk.any ? { pick: { has: (id) => pick.has(Number(id)), toggle: (id) => pick.toggle(Number(id)) } } : {})}
            empty={
              rows.length === 0
                ? "No riders in this location."
                : "No riders match."
            }
          />
        )}
      </FilterRail>
      {bulk.any && (
        <RiderBulkBar
          picked={pick.picked.map((id) => ({ id, name: byId.get(id)?.name || byId.get(id)?.mobile || `Rider ${id}`, status: byId.get(id)?.status }))}
          onClear={pick.clear}
          onFailed={pick.setPicked}
        />
      )}
    </div>
  );
}
