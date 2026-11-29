"use client";

/** A1 Dashboard and inbox (S3-18.2): today's tiles and what needs an admin. */
import Link from "next/link";

import { useDashboard } from "@/api/admin";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

const TILES: [string, string][] = [
  ["orders_today", "Orders today"],
  ["delivered_today", "Delivered today"],
  ["open_orders", "Open orders"],
  ["riders_online", "Riders online"],
  ["paused_areas", "Paused areas"],
];

function linkFor(kind: string, id: number): string {
  switch (kind) {
    case "shop_approval":
    case "rider_approval":
      return "/admin/approvals";
    case "unpaid_bill":
      return "/admin/bills";
    case "cash_problem":
      return `/admin/money?id=${id}`;
    default:
      return `/admin/orders?id=${id}`;
  }
}

export function DashboardScreen() {
  const dashboard = useDashboard();
  if (dashboard.isPending) return <LoadingState />;
  if (dashboard.isError) {
    return (
      <ErrorState message="The dashboard could not be loaded." onRetry={() => void dashboard.refetch()} />
    );
  }
  const { tiles, inbox } = dashboard.data;

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {TILES.map(([key, label]) => (
          <Card key={key} className="grid gap-1 p-4">
            <p className="text-3xl font-bold">{tiles[key as keyof typeof tiles]}</p>
            <p className="text-sm text-muted">{label}</p>
          </Card>
        ))}
      </div>
      <section aria-label={`Inbox (${inbox.length})`} className="grid gap-2">
        <h2 className="font-bold">Inbox ({inbox.length})</h2>
        {inbox.length === 0 && <EmptyState title="Nothing needs you right now." />}
        <ul className="grid gap-2">
          {inbox.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <Link
                href={linkFor(item.kind, item.id)}
                className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface p-3 hover:bg-canvas"
              >
                <span>
                  <span className="block font-bold">{item.title}</span>
                  <span className="text-sm text-muted">{item.detail}</span>
                </span>
                <span className="text-sm text-muted">
                  {new Date(item.since).toLocaleString("en-PH", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
