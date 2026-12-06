"use client";

/**
 * A1 Dashboard and inbox (S3-18.2): today's tiles and what needs an admin.
 *
 * UI2: "Needs you" tiles with the waiting counts, each linking to its list,
 * and the last 10 entries of the audit log.
 */
import Link from "next/link";

import { type AdminCounts, useAdminCounts, useAudit, useDashboard } from "@/api/admin";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

const TILES: [string, string][] = [
  ["orders_today", "Orders today"],
  ["delivered_today", "Delivered today"],
  ["open_orders", "Open orders"],
  ["riders_online", "Riders online"],
  ["paused_areas", "Paused areas"],
];

const NEEDS: [keyof AdminCounts, string, string][] = [
  ["approvals", "Waiting approvals", "/admin/approvals"],
  ["needs_rider", "Orders without a rider", "/admin/orders"],
  ["complaints", "Open complaints", "/admin/complaints"],
  ["payments", "Payments to check", "/admin/money"],
  ["bills_overdue", "Bills overdue", "/admin/bills"],
];

function NeedsYou() {
  const counts = useAdminCounts();
  if (!counts.data) return null;
  return (
    <section aria-labelledby="needs-heading" className="grid gap-2">
      <h2 id="needs-heading" className="font-bold">
        Needs you
      </h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {NEEDS.map(([key, label, href]) => {
          const value = counts.data[key];
          return (
            <Link
              key={key}
              href={href}
              className={
                value > 0
                  ? "grid gap-1 rounded-card border-2 border-warning bg-warning-soft p-4 hover:brightness-95"
                  : "grid gap-1 rounded-card border border-line bg-surface p-4 hover:bg-canvas"
              }
            >
              <span className="text-3xl font-bold">{value}</span>
              <span className="text-sm">{label}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function RecentActivity() {
  const audit = useAudit("");
  if (!audit.data) return null;
  const rows = audit.data.slice(0, 10);
  return (
    <section aria-labelledby="activity-heading" className="grid gap-2">
      <h2 id="activity-heading" className="font-bold">
        Recent activity
      </h2>
      {rows.length === 0 ? (
        <EmptyState title="Nothing recorded yet." />
      ) : (
        <ol className="grid gap-1 rounded-card border border-line bg-surface p-3 text-sm">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap justify-between gap-2 border-b border-line py-1 last:border-0">
              <span>
                <span className="font-bold">{row.who_label || "System"}</span> · {row.what.replaceAll(/[._]/g, " ")}{" "}
                <span className="text-muted">
                  {row.target_type} #{row.target_id}
                </span>
              </span>
              <span className="text-muted">
                {new Date(row.when).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              </span>
            </li>
          ))}
        </ol>
      )}
      <Link href="/admin/settings" className="text-sm font-bold text-brand underline">
        Full audit log
      </Link>
    </section>
  );
}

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
      <NeedsYou />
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
      <RecentActivity />
    </div>
  );
}
