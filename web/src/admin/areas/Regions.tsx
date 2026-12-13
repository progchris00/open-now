"use client";

/**
 * UI21: areas grouped by PH region. The Areas page shows the three busiest
 * regions (RegionsPreview); /admin/areas/regions lists every region
 * (AllRegionsDesk); each card links to the region's own page.
 */
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useAreaRegions } from "@/api/admin";
import type { components } from "@/api/schema";
import { cn } from "@/lib/cn";

import { Input } from "../ui/field";
import { PageHeader } from "../ui/page-header";
import { ErrorState, Skeleton } from "../ui/states";

type Region = components["schemas"]["RegionSummary"];

const DOT: Record<string, string> = { active: "bg-ad-green", paused: "bg-ad-amber", off: "bg-ad-muted" };
const STATUS: Record<string, string> = { active: "Active", paused: "Paused", off: "Off" };
const seeAll = (n: number) => (n === 1 ? "See 1 area" : `See all ${n} areas`);
export const regionHref = (code: string) => `/admin/areas/regions/${code}`;

function RegionCard({ region, level = 3 }: { region: Region; level?: 2 | 3 }) {
  const Heading = level === 2 ? "h2" : "h3";
  const empty = region.area_count === 0;
  const headingId = `region-${region.code}`;
  return (
    <article
      aria-label={region.name}
      className={cn("grid content-start gap-3 rounded-xl border border-ad-line bg-ad-surface p-4", empty && "border-dashed bg-ad-raised")}
    >
      <div className="flex items-baseline justify-between gap-2">
        <Heading id={headingId} className="text-lg font-bold">
          {region.name}
        </Heading>
        <span className="ad-num text-sm text-ad-muted">
          {region.area_count} {region.area_count === 1 ? "area" : "areas"}
        </span>
      </div>
      {empty ? (
        <p className="text-sm text-ad-muted">No areas yet</p>
      ) : (
        <>
          <p className="text-sm text-ad-muted">
            <span className="ad-num">{region.active}</span> active · <span className="ad-num">{region.paused}</span> paused ·{" "}
            <span className="ad-num">{region.shops}</span> shops
            {region.provinces.length > 0 && <> · {region.provinces.join(", ")}</>}
          </p>
          <ul className="grid gap-1">
            {region.preview.map((a) => (
              <li key={a.id} className="flex items-center gap-2 text-sm">
                <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", DOT[a.status])} />
                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                <span className="text-xs text-ad-muted">
                  {a.province} · {STATUS[a.status]}
                </span>
              </li>
            ))}
          </ul>
          <Link
            href={regionHref(region.code)}
            aria-label={`${seeAll(region.area_count)} in ${region.name}`}
            className="inline-flex items-center gap-1 justify-self-start text-sm font-semibold text-ad-green hover:underline"
          >
            {seeAll(region.area_count)}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </>
      )}
    </article>
  );
}

/** On the Areas page: the three regions with the most areas. */
export function RegionsPreview() {
  const regions = useAreaRegions();
  const all = regions.data ?? [];
  const top = all.filter((r) => r.code !== "none" && r.area_count > 0).slice(0, 3);
  const total = all.filter((r) => r.code !== "none").length;
  return (
    <section aria-labelledby="by-region" className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="by-region" className="text-[19px] font-bold">
          By region
        </h2>
        {total > 0 && (
          <Link href="/admin/areas/regions" className="inline-flex items-center gap-1 text-sm font-semibold text-ad-green hover:underline">
            View all regions ({total})
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {regions.isPending && <Skeleton label="Loading regions" lines={3} />}
      {regions.isError && <ErrorState message="Regions could not be loaded." onRetry={() => void regions.refetch()} />}
      {regions.data && top.length === 0 && <p className="text-sm text-ad-muted">No areas yet. Add one below.</p>}
      {top.length > 0 && (
        <div className="grid gap-3 md:grid-cols-3">
          {top.map((r) => (
            <RegionCard key={r.code} region={r} />
          ))}
        </div>
      )}
    </section>
  );
}

/** /admin/areas/regions: every region, busiest first; empty ones at the end. */
export function AllRegionsDesk() {
  const regions = useAreaRegions();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = (regions.data ?? []).filter(
    (r) => !q || r.name.toLowerCase().includes(q) || r.provinces.some((p) => p.toLowerCase().includes(q)),
  );
  return (
    <section aria-labelledby="regions-heading" className="grid gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-ad-muted">
        <Link href="/admin/areas" className="font-semibold text-ad-green hover:underline">
          Areas
        </Link>{" "}
        › Regions
      </nav>
      <PageHeader id="regions-heading" title="Regions" description="Every region in the Philippines and the Openow areas in each." />
      <div role="search" aria-label="Search regions" className="flex">
        <label className="grid w-full gap-1 text-sm font-semibold sm:w-80">
          Find a region
          <Input type="search" placeholder="Region or province" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {regions.isPending && <Skeleton label="Loading regions" lines={6} />}
      {regions.isError && <ErrorState message="Regions could not be loaded." onRetry={() => void regions.refetch()} />}
      {regions.data && shown.length === 0 && <p className="text-ad-muted">No region matches.</p>}
      {shown.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((r) => (
            <RegionCard key={r.code} region={r} level={2} />
          ))}
        </div>
      )}
    </section>
  );
}
