"use client";

/**
 * UI15-7 Riders: every rider. Summary cards (all, approved, online now,
 * waiting approval, paused) filter the list; Location (where they live, or
 * their area) and a search narrow it; a row opens the rider's page.
 */
import { Bike, CircleCheck, CirclePause, Hourglass, type LucideIcon, Radio } from "lucide-react";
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
];

export function RidersDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const where = whereFrom(params);
  const show = params.get("show") ?? "";
  const [query, setQuery] = useState("");
  const riders = useRiderList(where);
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
      key: "online",
      header: "Now",
      cell: (r) => (
        <Badge tone={r.online ? "green" : "neutral"}>
          {r.online ? "Online" : "Offline"}
        </Badge>
      ),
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
      cell: (r) => <Money value={r.cash_on_hand ?? "0"} />,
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
        tiles={CARDS.map((c) => ({
          key: c.key || "all",
          label: c.label,
          value: rows.filter(c.match).length,
        }))}
      />
      <FilterRail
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
        bar={
          <>
            <LocationFilter
              where={where}
              onChange={(w) => go(whereParams(w))}
            />
            <label className="grid gap-1 text-sm font-semibold">
              Find a rider
              <Input
                type="search"
                placeholder="Name or number"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </>
        }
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
            onOpen={(r) => router.push(`/admin/riders/${r.id}`)}
            empty={
              rows.length === 0
                ? "No riders in this location."
                : "No riders match."
            }
          />
        )}
      </FilterRail>
    </div>
  );
}
