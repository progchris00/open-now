"use client";

/**
 * UI4-3 The desk (the admin's home). First what needs a person: the oldest
 * waiting items across every queue, each with its one action. Then today in
 * one line, the areas as a plan (paused ones marked), and recent activity.
 * No stat-tile row.
 */
import Link from "next/link";

import { useAudit, useDashboard } from "@/api/admin";
import { auditAction, describeKey, formatValue } from "@/features/admin/settings/catalog";

import { adButton } from "../ui/button";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { PageHeader } from "../ui/page-header";
import { DashboardMap } from "./DashboardMap";
import { StatsBlock } from "./Stats";

type Inbox = { kind: string; id: number; title: string; detail: string; since: string };

export const ACTIONS: Record<string, { label: string; href: (id: number) => string }> = {
  shop_approval: { label: "Review shop", href: () => "/admin/approvals" },
  rider_approval: { label: "Review rider", href: () => "/admin/approvals" },
  unpaid_bill: { label: "Open bill", href: () => "/admin/bills" },
  cash_problem: { label: "Check cash", href: (id) => `/admin/money?open=case-${id}` },
};

export function actionFor(item: Pick<Inbox, "kind" | "id">) {
  const known = ACTIONS[item.kind];
  return known
    ? { label: known.label, href: known.href(item.id) }
    : { label: "Open order", href: `/admin/orders?open=order-${item.id}` };
}

/** "4 min", "2 h 5 min", "3 days". */
export function waited(since: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) {
    const rest = minutes % 60;
    return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`;
  }
  const days = Math.floor(minutes / (24 * 60));
  return days === 1 ? "1 day" : `${days} days`;
}

export const NEXT_UP = 10;

function NextUp({ items, now }: { items: Inbox[]; now: number }) {
  const oldest = [...items].sort((a, b) => a.since.localeCompare(b.since)).slice(0, NEXT_UP);
  return (
    <section aria-labelledby="next-up" className="grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="next-up" className="text-[19px] font-bold">
          Next up
        </h2>
        {items.length > NEXT_UP && <p className="text-sm text-ad-muted">Oldest {NEXT_UP} of {items.length}</p>}
      </div>
      <ol className="divide-y divide-ad-line overflow-hidden rounded-xl border border-ad-line bg-ad-surface">
        {oldest.map((item) => {
          const action = actionFor(item);
          return (
            <li key={`${item.kind}-${item.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <span className="ad-num w-20 shrink-0 font-semibold text-ad-amber-ink">{waited(item.since, now)}</span>
              <span className="grid min-w-0 flex-1 basis-56">
                <span className="font-semibold">{item.title}</span>
                <span className="text-sm text-ad-muted">{item.detail}</span>
              </span>
              <Link href={action.href} className={adButton({ variant: "secondary", size: "sm" })}>
                {action.label}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Today({ tiles }: { tiles: { orders_today: number; delivered_today: number; open_orders: number; riders_online: number; paused_areas: number } }) {
  return (
    <p className="text-[17px] text-ad-muted">
      Today: <strong className="ad-num text-ad-ink">{tiles.orders_today}</strong> orders,{" "}
      <strong className="ad-num text-ad-ink">{tiles.delivered_today}</strong> delivered,{" "}
      <strong className="ad-num text-ad-ink">{tiles.open_orders}</strong> on the way.{" "}
      <strong className="ad-num text-ad-ink">{tiles.riders_online}</strong>{" "}
      {tiles.riders_online === 1 ? "rider" : "riders"} online.
      {tiles.paused_areas > 0 && (
        <>
          {" "}
          <span className="text-ad-red">
            {tiles.paused_areas} {tiles.paused_areas === 1 ? "area is" : "areas are"} paused.
          </span>
        </>
      )}
    </p>
  );
}

function Activity() {
  const audit = useAudit("");
  const now = audit.dataUpdatedAt;
  const rows = audit.data?.slice(0, 10) ?? [];
  return (
    <section aria-labelledby="activity" className="grid content-start gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id="activity" className="text-[19px] font-bold">
          Recent activity
        </h2>
        <Link href="/admin/settings?tab=audit" className="text-sm font-semibold text-ad-green hover:underline">
          Full audit log
        </Link>
      </div>
      {audit.isPending && <Skeleton label="Loading activity" />}
      {audit.isError && <p className="text-ad-muted">Activity could not be loaded.</p>}
      {audit.data && rows.length === 0 && <p className="text-ad-muted">Nothing recorded yet.</p>}
      {rows.length > 0 && (
        <ol className="grid gap-3">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-0.5 border-l-2 border-ad-line pl-3">
              <span className="font-semibold">
                {row.who_label || "System"}: {auditAction(row.what).toLowerCase()}
              </span>
              <span className="text-sm text-ad-muted">
                {row.what === "setting.value"
                  ? `${describeKey(row.target_id).label}: ${formatValue(row.target_id, row.before)} to ${formatValue(row.target_id, row.after)}`
                  : `${row.target_type} #${row.target_id}`}
                , {waited(row.when, now)} ago
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function Desk() {
  const dashboard = useDashboard();
  const now = dashboard.dataUpdatedAt || 0;
  return (
    <div className="grid gap-8">
      <PageHeader title="Dashboard" description="Today at a glance, and what needs you now.">
        {dashboard.data && <Today tiles={dashboard.data.tiles} />}
      </PageHeader>
      <StatsBlock />
      {dashboard.isPending && <Skeleton label="Loading the desk" lines={6} />}
      {dashboard.isError && (
        <ErrorState message="The desk could not be loaded." onRetry={() => void dashboard.refetch()} />
      )}
      {dashboard.data &&
        (dashboard.data.inbox.length > 0 ? (
          <NextUp items={dashboard.data.inbox} now={now} />
        ) : (
          <EmptyState title="Nothing is waiting.">
            <p className="text-ad-muted">New work shows here and in the rail as it comes in.</p>
          </EmptyState>
        ))}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <DashboardMap />
        <Activity />
      </div>
    </div>
  );
}
