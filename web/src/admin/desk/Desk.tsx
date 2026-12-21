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
import { NeedsYou } from "./NeedsYou";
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
 * UI6-4 layout. xl: main column (figures, map, per hour + top shops) with the
 * activity rail on the right; cash & payments across the bottom. Smaller
 * screens stack in DOM order: figures, map, activity, per hour, top shops, cash.
 */
export function Desk() {
  const dashboard = useDashboard();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Dashboard"
        description="Work first, then today's figures."
        actions={<PausedChip count={dashboard.data?.tiles.paused_areas ?? 0} />}
      />
      {/* UI42-2: the work comes first, across the full width. */}
      <NeedsYou />
      {/*
        UI7-5 two columns on wide screens: main (figures, map, per hour + top
        shops, cash & payments) and a sticky side (at a glance, activity), so
        nothing can run under the rail. Below xl the wrappers dissolve
        (display: contents) and order-* stacks: figures, map, glance,
        activity, per hour + top shops, cash.
      */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div data-column="main" className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-6">
          <div className="order-1 min-w-0 xl:order-none">
            <FiguresStrip />
          </div>
          <div className="order-2 min-w-0 xl:order-none">
            <DashboardMap />
          </div>
          <WaitsPanel className="order-2 min-w-0 xl:order-none" />
          <div className="order-5 grid min-w-0 gap-6 lg:grid-cols-2 xl:order-none">
            <HourPanel />
            <TopShopsPanel />
          </div>
          <CashPanel className="order-6 min-w-0 xl:order-none" />
        </div>
        <div data-column="side" className="contents xl:sticky xl:top-[7.5rem] xl:flex xl:max-h-[calc(100vh-9rem)] xl:min-w-0 xl:flex-col xl:gap-6">
          <Glance className="order-3 xl:order-none" />
          <Activity className="order-4 max-h-[32rem] min-h-0 xl:order-none xl:max-h-none xl:flex-1" />
        </div>
      </div>
    </div>
  );
}
