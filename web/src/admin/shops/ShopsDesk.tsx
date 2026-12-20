"use client";

/**
 * UI15-6 Shops: every shop, not just today's. Summary cards (all, open for
 * orders, paused, waiting approval) filter the list; the Location filter and
 * a search narrow it; a row opens the shop's own page.
 */
import { CircleCheck, CirclePause, Hourglass, Store } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { usePlacesUnmatched, useShopList } from "@/api/admin";
import Link from "next/link";

import { Badge, type Tone } from "../ui/badge";
import { Input } from "../ui/field";
import { LocationFilter, whereFrom, whereParams } from "../ui/LocationFilter";
import { PageHeader } from "../ui/page-header";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { SavedViews } from "../ui/SavedViews";

type Row = NonNullable<ReturnType<typeof useShopList>["data"]>[number];

export const SHOP_STATUS: Record<string, [string, Tone]> = {
  approved: ["Open for orders", "green"],
  paused: ["Paused", "amber"],
  pending: ["Waiting approval", "blue"],
  disabled: ["Disabled", "neutral"],
};
const CARDS = [
  { key: "", label: "All shops", icon: Store },
  { key: "approved", label: "Open for orders", icon: CircleCheck },
  { key: "paused", label: "Paused", icon: CirclePause },
  { key: "pending", label: "Waiting approval", icon: Hourglass },
];

export function ShopsDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const where = whereFrom(params);
  const status = params.get("status") ?? "";
  const [query, setQuery] = useState("");
  const shops = useShopList(where);
  const unmatched = usePlacesUnmatched();
  const go = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const rows = (shops.data ?? []).filter(
    (s) =>
      !query.trim() ||
      `${s.name} ${s.place_label ?? s.barangay}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const shown = status ? rows.filter((s) => s.status === status) : rows;
  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Shop",
      cell: (s) => <span className="font-semibold">{s.name}</span>,
      sortBy: (s) => s.name,
    },
    {
      key: "status",
      header: "Status",
      cell: (s) => (
        <Badge tone={SHOP_STATUS[s.status ?? ""]?.[1] ?? "neutral"}>
          {SHOP_STATUS[s.status ?? ""]?.[0] ?? s.status}
        </Badge>
      ),
    },
    { key: "type", header: "Type", cell: (s) => s.category_name },
    {
      key: "place",
      header: "Where",
      cell: (s) => (
        <span className="text-sm">
          {s.place_label || `${s.barangay}, ${s.area_name}`}
        </span>
      ),
      sortBy: (s) => s.place_label || s.barangay,
    },
    {
      key: "since",
      header: "Joined",
      wide: true,
      cell: (s) => (
        <span className="ad-num">
          {new Date(s.created_at).toLocaleDateString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
      ),
      sortBy: (s) => s.created_at,
    },
  ];
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Shops"
        description="Every shop: where it is, how it's doing, its menu and documents."
      />
      {/* UI16-6: barangays that didn't match the official list. */}
      {(unmatched.data?.length ?? 0) > 0 && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-xl bg-ad-amber-soft px-4 py-3 text-ad-amber-ink"
        >
          {unmatched.data!.length}{" "}
          {unmatched.data!.length === 1 ? "place doesn't" : "places don't"}{" "}
          match the official barangay list.
          <Link href="/admin/places" className="font-semibold underline">
            Fix them
          </Link>
        </p>
      )}
      <StatTiles
        label="Shops at a glance"
        loading={!shops.data}
        tiles={CARDS.map((c) => ({
          key: c.key || "all",
          label: c.label,
          value: c.key
            ? rows.filter((s) => s.status === c.key).length
            : rows.length,
        }))}
      />
      <FilterRail
        actions={<SavedViews page="shops" />}
        filters={
          <>
            <ShowFilter
              value={status}
              onChange={(value) => go({ status: value })}
              options={CARDS.map((c) => ({
                value: c.key,
                label: c.key ? c.label : "All",
                icon: c.icon,
                count: shops.data
                  ? c.key
                    ? rows.filter((s) => s.status === c.key).length
                    : rows.length
                  : undefined,
              }))}
            />
          </>
        }
        // UI26: search · filter icon in one row; the location under the icon.
        search={<Input type="search" aria-label="Find a shop" placeholder="Shop or barangay" value={query} onChange={(e) => setQuery(e.target.value)} />}
        active={where.area || where.province ? 1 : 0}
        bar={<LocationFilter where={where} onChange={(w) => go(whereParams(w))} />}
      >
        {shops.isPending ? (
          <Skeleton label="Loading shops" lines={6} />
        ) : shops.isError ? (
          <ErrorState
            message="Shops could not be loaded."
            onRetry={() => void shops.refetch()}
          />
        ) : (
          <Table
            caption="Shops"
            prefKey="shops"
            rows={shown}
            columns={columns}
            rowKey={(s) => s.id}
            rowLabel={(s) => s.name}
            rowVersion={(s) => s.status ?? ""}
            onOpen={(s) => router.push(`/admin/shops/${s.id}`)}
            empty={
              rows.length === 0
                ? "No shops in this location."
                : "No shops match."
            }
          />
        )}
      </FilterRail>
    </div>
  );
}
