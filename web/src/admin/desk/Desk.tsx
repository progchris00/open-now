"use client";

/**
 * UI6-4 The dashboard: today's figures in one strip, the live map, orders per
 * hour and top shops, cash & payments, with recent activity on the right.
 */
import Link from "next/link";

import { useDashboard } from "@/api/admin";

import { PageHeader } from "../ui/page-header";
import { Activity } from "./Activity";
import { DashboardMap } from "./DashboardMap";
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
    <div className="grid gap-6">
      <PageHeader
        title="Dashboard"
        description="Today at a glance."
        actions={<PausedChip count={dashboard.data?.tiles.paused_areas ?? 0} />}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 xl:col-start-1">
          <FiguresStrip />
        </div>
        <div className="min-w-0 xl:col-start-1">
          <DashboardMap />
        </div>
        <Activity className="max-h-[32rem] xl:sticky xl:top-6 xl:col-start-2 xl:row-span-3 xl:row-start-1 xl:max-h-[calc(100vh-3rem)] xl:self-start" />
        <div className="grid min-w-0 gap-6 lg:grid-cols-2 xl:col-start-1">
          <HourPanel />
          <TopShopsPanel />
        </div>
        <CashPanel className="xl:col-span-2" />
      </div>
    </div>
  );
}
