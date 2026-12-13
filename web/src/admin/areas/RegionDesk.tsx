"use client";

/**
 * UI21-3: one region's page (e.g. CALABARZON): tiles, the Show filter on the
 * left, province and search above the table, and every area in the region.
 * Editing stays on the Areas page (one editor): rows link there.
 */
import { CircleCheck, CirclePause, CircleOff, MapPinned } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useAreaRegion } from "@/api/admin";
import { ApiError } from "@/api/client";
import type { components } from "@/api/schema";

import { Badge, type Tone } from "../ui/badge";
import { Input, Select } from "../ui/field";
import { PageHeader } from "../ui/page-header";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";

type Row = components["schemas"]["RegionArea"];

const STATUS: Record<string, [string, Tone]> = { active: ["Active", "green"], paused: ["Paused", "amber"], off: ["Off", "neutral"] };

export function RegionDesk({ code }: { code: string }) {
  const region = useAreaRegion(code);
  const [show, setShow] = useState("");
  const [province, setProvince] = useState("");
  const [query, setQuery] = useState("");

  const crumbs = (name?: string) => (
    <nav aria-label="Breadcrumb" className="text-sm text-ad-muted">
      <Link href="/admin/areas" className="font-semibold text-ad-green hover:underline">
        Areas
      </Link>{" "}
      ›{" "}
      <Link href="/admin/areas/regions" className="font-semibold text-ad-green hover:underline">
        Regions
      </Link>
      {name && <> › {name}</>}
    </nav>
  );

  if (region.isPending) return <Skeleton label="Loading the region" lines={6} />;
  if (region.isError) {
    const missing = region.error instanceof ApiError && region.error.status === 404;
    return (
      <section className="grid gap-4">
        {crumbs()}
        {missing ? (
          <>
            <PageHeader title="Region not found" description="Region not found." />
            <Link href="/admin/areas/regions" className="font-semibold text-ad-green hover:underline">
              See all regions
            </Link>
          </>
        ) : (
          <ErrorState message="The region could not be loaded." onRetry={() => void region.refetch()} />
        )}
      </section>
    );
  }

  const data = region.data;
  const rows = data.areas;
  const provinces = [...new Set(rows.map((a) => a.province))].sort();
  const q = query.trim().toLowerCase();
  const narrowed = rows.filter((a) => (!province || a.province === province) && (!q || a.name.toLowerCase().includes(q) || a.province.toLowerCase().includes(q)));
  const shown = narrowed.filter((a) => !show || a.status === show);
  const count = (s: string) => narrowed.filter((a) => !s || a.status === s).length;

  const columns: Column<Row>[] = [
    { key: "name", header: "Area", cell: (a) => <span className="font-semibold">{a.name}</span>, sortBy: (a) => a.name },
    { key: "province", header: "Province", cell: (a) => a.province, sortBy: (a) => a.province },
    { key: "cities", header: "Cities covered", cell: (a) => <span className="ad-num">{a.cities}</span>, sortBy: (a) => a.cities, wide: true },
    { key: "shops", header: "Shops", cell: (a) => <span className="ad-num">{a.shops}</span>, sortBy: (a) => a.shops },
    { key: "riders", header: "Riders", cell: (a) => <span className="ad-num">{a.riders}</span>, sortBy: (a) => a.riders },
    { key: "status", header: "Status", cell: (a) => <Badge tone={STATUS[a.status][1]}>{STATUS[a.status][0]}</Badge>, sortBy: (a) => a.status },
    {
      key: "edit",
      header: "Edit",
      cell: (a) => (
        // A full load, so the Areas page reads ?area= and opens the editor (UI21-4).
        <a href={`/admin/areas?area=${a.id}`} aria-label={`Edit ${a.name}`} className="font-semibold text-ad-green hover:underline">
          Edit
        </a>
      ),
    },
  ];

  return (
    <section aria-labelledby="region-heading" className="grid gap-6">
      {crumbs(data.name)}
      <PageHeader id="region-heading" title={data.name} description="Every Openow area in this region." />
      <StatTiles
        label={`${data.name} at a glance`}
        tiles={[
          { key: "areas", label: "Areas", value: rows.length },
          { key: "active", label: "Active", value: rows.filter((a) => a.status === "active").length },
          { key: "paused", label: "Paused", value: rows.filter((a) => a.status === "paused").length, tone: rows.some((a) => a.status === "paused") ? "amber" : "plain" },
          { key: "shops", label: "Shops", value: rows.reduce((n, a) => n + a.shops, 0) },
          { key: "riders", label: "Riders", value: rows.reduce((n, a) => n + a.riders, 0) },
        ]}
      />
      <FilterRail
        filters={
          <ShowFilter
            value={show}
            onChange={setShow}
            options={[
              { value: "", label: "All", icon: MapPinned, count: count("") },
              { value: "active", label: "Active", icon: CircleCheck, count: count("active") },
              { value: "paused", label: "Paused", icon: CirclePause, count: count("paused") },
              { value: "off", label: "Off", icon: CircleOff, count: count("off") },
            ]}
          />
        }
        bar={
          <>
            <label className="grid gap-1 text-sm font-semibold">
              Province
              <Select value={province} onChange={(e) => setProvince(e.target.value)}>
                <option value="">Every province</option>
                {provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Find an area
              <Input type="search" placeholder="Area or province" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </>
        }
      >
        <Table
          caption={`Areas in ${data.name}`}
          prefKey="region-areas"
          rows={shown}
          columns={columns}
          rowKey={(a) => a.id}
          rowLabel={(a) => a.name}
          empty={rows.length === 0 ? "No areas in this region yet." : "No areas match."}
        />
      </FilterRail>
    </section>
  );
}
