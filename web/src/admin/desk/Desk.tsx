"use client";

/**
 * UI6-4 The dashboard: today's figures in one strip, the live map, orders per
 * hour and top shops, cash & payments; at a glance and recent activity on the right.
 */
import Link from "next/link";

import { useDashboard } from "@/api/admin";

import { PageHeader } from "../ui/page-header";
import { Activity } from "./Activity";
import { DashboardMap } from "./DashboardMap";
import { Glance } from "./Glance";
import { Lanes } from "./Lanes";
import { WaitsPanel } from "./WaitsPanel";
import { CashPanel, FiguresStrip, HourPanel, TopShopsPanel } from "./Stats";

function PausedChip({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <Link
      href="/admin/areas"
      className="inline-flex items-center gap-1.5 rounded-full bg-ad-red-soft px-3 py-1 text-sm font-semibold text-ad-red hover:underline"
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-ad-red" />
      {count} {count === 1 ? "area" : "areas"} paused
    </Link>
  );
}

/**
 * UI43-3 the Now board: the lanes of what needs a person first, then today's
 * figures, then the live map beside recent activity, then the day's rhythm
 * (orders per hour, top shops, cash & payments, at a glance, waits by area).
 */
export function Desk() {
  const dashboard = useDashboard();
  return (
    // UI84-8: the sections cascade in once (reduced motion: a short fade).
    <div className="m-stagger grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Dashboard"
        description="Work first, then today's figures."
        actions={<PausedChip count={dashboard.data?.tiles.paused_areas ?? 0} />}
      />
      <Lanes />
      <FiguresStrip />
      <div data-row="live" className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="min-w-0">
          <DashboardMap />
        </div>
        <Activity className="max-h-[32rem] min-h-0" />
      </div>
      <div data-row="rhythm" className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[repeat(2,minmax(0,1fr))] xl:grid-cols-[repeat(3,minmax(0,1fr))]">
        <HourPanel className="md:col-span-2" />
        <TopShopsPanel />
        <CashPanel className="min-w-0 md:col-span-2" />
        <Glance />
        <WaitsPanel className="min-w-0 md:col-span-2 xl:col-span-3" />
      </div>
    </div>
  );
}
