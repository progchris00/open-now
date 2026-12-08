"use client";

/**
 * UI4-3 The desk (the admin's home). First what needs a person: the oldest
 * waiting items across every queue, each with its one action. Then today in
 * one line, the areas as a plan (paused ones marked), and recent activity.
 * No stat-tile row.
 */
import Link from "next/link";

import { useAdminAreas, useAudit, useDashboard, useLiveMap } from "@/api/admin";
import { auditAction, describeKey, formatValue } from "@/features/admin/settings/catalog";
import { cn } from "@/lib/cn";

import { adButton } from "../ui/button";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { PageHeader } from "../ui/page-header";
import { layout, projector } from "../sign-in/AreaPlan";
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

function Areas() {
  const areas = useAdminAreas();
  const live = useLiveMap();
  if (areas.isPending) return <Skeleton label="Loading areas" lines={4} />;
  if (areas.isError || !areas.data?.length) return null;
  const input = areas.data.map((a) => ({ id: a.id, name: a.name, lat: a.lat, lng: a.lng, km: Number(a.radius_km ?? 5) }));
  const spots = layout(input);
  const project = projector(input)!;
  const orders = live.data?.orders ?? [];
  const riders = live.data?.riders ?? [];
  const waiting = orders.filter((o) => !o.has_rider).length;
  const paused = new Set(areas.data.filter((a) => a.paused).map((a) => a.id));
  return (
    <section aria-labelledby="areas-plan" className="grid content-start gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id="areas-plan" className="text-[19px] font-bold">
          Areas
        </h2>
        <Link href="/admin/areas" className="text-sm font-semibold text-ad-green hover:underline">
          Edit areas
        </Link>
      </div>
      <figure className="grid gap-2 rounded-xl border border-ad-line bg-ad-surface p-3">
        <svg viewBox="0 0 480 480" role="group" aria-label={`Areas: ${areas.data.map((a) => `${a.name}${a.paused ? " (paused)" : ""}`).join(", ")}`} className="w-full">
          {spots.map((s) => (
            <g key={s.id}>
              <circle
                cx={s.x}
                cy={s.y}
                r={s.r}
                className={cn(
                  "[stroke-width:2]",
                  paused.has(s.id) ? "fill-ad-red/10 stroke-ad-red [stroke-dasharray:6_5]" : "fill-ad-green/10 stroke-ad-green",
                )}
              />
              <text x={s.x} y={s.y + 5} textAnchor="middle" className="fill-ad-ink text-[15px] font-semibold">
                {s.name}
              </text>
            </g>
          ))}
          {orders.map((o) => {
            const p = project.at(o.shop_lat, o.shop_lng);
            return (
              <Link key={`o-${o.id}`} href={`/admin/orders?open=order-${o.id}`} aria-label={`Order #${o.id}, ${o.shop}, ${o.has_rider ? "has a rider" : "needs a rider"}`}>
                <circle cx={p.x} cy={p.y} r="7" className={cn("stroke-ad-surface [stroke-width:2]", o.has_rider ? "fill-ad-green" : "fill-ad-amber")} />
              </Link>
            );
          })}
          {riders.map((r) => {
            const p = project.at(r.lat, r.lng);
            return <rect key={`r-${r.id}`} x={p.x - 6} y={p.y - 6} width="12" height="12" rx="2" className="fill-ad-blue stroke-ad-surface [stroke-width:2]"><title>{r.name}</title></rect>;
          })}
        </svg>
        <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ad-muted">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-ad-green" /> Taking orders
          </span>
          {live.data && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-ad-amber" /> Needs a rider ({waiting})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-ad-green" /> Order with rider ({orders.length - waiting})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-sm bg-ad-blue" /> Rider ({live.data.riders_online} online)
              </span>
            </>
          )}
          {paused.size > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-ad-red" /> Paused
            </span>
          )}
        </figcaption>
      </figure>
    </section>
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
        <Areas />
        <Activity />
      </div>
    </div>
  );
}
