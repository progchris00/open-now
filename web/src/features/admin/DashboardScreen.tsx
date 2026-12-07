"use client";

/**
 * A1 Dashboard and inbox (S3-18.2): today's tiles and what needs an admin.
 *
 * UI2: "Needs you" tiles with the waiting counts, each linking to its list,
 * and the last 10 entries of the audit log.
 * UI3-3: a greeting with the areas' status, warning tiles for waiting work
 * (All clear at zero), today's figures, and the inbox beside recent activity.
 */
import {
  Bike,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  History,
  Inbox,
  MessageSquareWarning,
  ReceiptText,
  Store,
  UserCheck,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { type AdminCounts, useAdminCounts, useAudit, useDashboard } from "@/api/admin";
import { useMe } from "@/api/auth";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { auditAction, describeKey, formatValue } from "./settings/catalog";
import { PageHeader } from "./ui/PageHeader";
import { StatTile } from "./ui/StatTile";

const TILES: [string, string][] = [
  ["orders_today", "Orders today"],
  ["delivered_today", "Delivered today"],
  ["open_orders", "Open orders"],
  ["riders_online", "Riders online"],
  ["paused_areas", "Paused areas"],
];

const NEEDS: [keyof AdminCounts, string, string, ReactNode][] = [
  ["approvals", "Waiting approvals", "/admin/approvals", <UserCheck key="i" className="size-4" />],
  ["needs_rider", "Orders without a rider", "/admin/orders", <ClipboardList key="i" className="size-4" />],
  ["complaints", "Open complaints", "/admin/complaints", <MessageSquareWarning key="i" className="size-4" />],
  ["payments", "Payments to check", "/admin/money", <Wallet key="i" className="size-4" />],
  ["bills_overdue", "Bills overdue", "/admin/bills", <ReceiptText key="i" className="size-4" />],
];

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** "12 min ago", "2 h ago", or the date for anything older than a day. */
function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return when(iso);
}

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function Section({
  id,
  title,
  icon,
  action,
  children,
  label,
  className,
}: {
  id: string;
  title: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={label ? undefined : id}
      aria-label={label}
      className={cn("grid content-start overflow-hidden rounded-card border border-line bg-surface", className)}
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        {icon && (
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-control bg-brand-soft text-brand-strong">
            {icon}
          </span>
        )}
        <h2 id={id} className="flex-1 text-heading">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function NeedsYou() {
  const counts = useAdminCounts();
  if (!counts.data) return null;
  const waiting = NEEDS.reduce((sum, [key]) => sum + counts.data[key], 0);
  return (
    <section aria-labelledby="needs-heading" className="grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="needs-heading" className="text-heading">
          Needs you
        </h2>
        <p className="text-sm text-muted">{waiting === 0 ? "Nothing is waiting on an admin." : `${waiting} waiting in all`}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {NEEDS.map(([key, label, href, icon]) => {
          const value = counts.data[key];
          return (
            <StatTile
              key={key}
              label={label}
              value={value}
              href={href}
              icon={icon}
              tone={value > 0 ? "warning" : "clear"}
              hint={value > 0 ? "Open the list →" : undefined}
            />
          );
        })}
      </div>
    </section>
  );
}

const KIND_ICON: Record<string, ReactNode> = {
  shop_approval: <Store className="size-4" />,
  rider_approval: <Bike className="size-4" />,
  unpaid_bill: <ReceiptText className="size-4" />,
  cash_problem: <Wallet className="size-4" />,
};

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

function RecentActivity() {
  const audit = useAudit("");
  const rows = audit.data?.slice(0, 10) ?? [];
  return (
    <Section
      id="activity-heading"
      title="Recent activity"
      icon={<History className="size-4" />}
      action={
        <Link href="/admin/settings" className="text-sm font-bold text-brand underline-offset-2 hover:underline">
          Full audit log
        </Link>
      }
    >
      {audit.isPending && <LoadingState label="Loading activity…" />}
      {audit.isError && <p className="px-5 py-6 text-sm text-muted">Activity could not be loaded.</p>}
      {audit.data && rows.length === 0 && <p className="px-5 py-6 text-sm text-muted">Nothing recorded yet.</p>}
      {rows.length > 0 && (
        <ol className="divide-y divide-line">
          {rows.map((row) => {
            const isSetting = row.what === "setting.value";
            return (
              <li key={row.id} className="grid gap-0.5 px-5 py-3 text-sm">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-bold">{auditAction(row.what)}</span>
                  <time dateTime={row.when} className="text-xs text-muted tabular-nums">
                    {when(row.when)}
                  </time>
                </p>
                <p className="text-muted">
                  {isSetting
                    ? `${describeKey(row.target_id).label}: ${formatValue(row.target_id, row.before)} → ${formatValue(row.target_id, row.after)}`
                    : `${row.target_type} #${row.target_id}`}{" "}
                  · by <span className="text-ink">{row.who_label || "System"}</span>
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

export function DashboardScreen() {
  const dashboard = useDashboard();
  const me = useMe().data;
  // Read the clock once, when the page opens, for the greeting and "2 h ago".
  const [now] = useState(() => Date.now());

  if (dashboard.isPending) return <LoadingState skeleton />;
  if (dashboard.isError) {
    return <ErrorState message="The dashboard could not be loaded." onRetry={() => void dashboard.refetch()} />;
  }
  const { tiles, inbox } = dashboard.data;
  const firstName = me?.name?.trim().split(/\s+/)[0];
  const today = new Date(now);
  const paused = tiles.paused_areas;

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow={today.toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" })}
        title={firstName ? `${greeting(today.getHours())}, ${firstName}` : greeting(today.getHours())}
        description="What waits on you, and how today is going."
        actions={
          paused > 0 ? (
            <Link
              href="/admin/shops-today"
              className="inline-flex items-center gap-1.5 rounded-full border border-warning bg-warning-soft px-3 py-1.5 text-sm font-bold text-warning"
            >
              <CircleAlert aria-hidden="true" className="size-4" />
              {paused === 1 ? "1 area paused" : `${paused} areas paused`}
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-sm font-bold text-brand-strong">
              <CircleCheck aria-hidden="true" className="size-4" />
              All areas open
            </span>
          )
        }
      />

      <NeedsYou />

      <section aria-labelledby="today-heading" className="grid gap-3">
        <h2 id="today-heading" className="text-heading">
          Today
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {TILES.map(([key, label]) => (
            <StatTile key={key} label={label} value={tiles[key as keyof typeof tiles]} />
          ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem] xl:items-start">
        <Section
          id="inbox-heading"
          label={`Inbox (${inbox.length})`}
          title={
            <>
              Inbox <span className="text-muted tabular-nums">({inbox.length})</span>
            </>
          }
          icon={<Inbox className="size-4" />}
        >
          {inbox.length === 0 ? (
            <div className="grid justify-items-center gap-2 px-5 py-10 text-center">
              <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-canvas text-brand">
                <CircleCheck className="size-6" />
              </span>
              <p className="font-bold">Nothing needs you right now.</p>
              <p className="text-sm text-muted">New approvals, cash problems and late orders show here.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {inbox.map((item) => (
                <li key={`${item.kind}-${item.id}`}>
                  <Link
                    href={linkFor(item.kind, item.id)}
                    className="flex items-center gap-3 px-5 py-3.5 hover:bg-canvas focus-visible:-outline-offset-3"
                  >
                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-control bg-canvas text-muted">
                      {KIND_ICON[item.kind] ?? <ClipboardList className="size-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{item.title}</span>
                      <span className="block truncate text-sm text-muted">{item.detail}</span>
                    </span>
                    <time dateTime={item.since} title={when(item.since)} className="shrink-0 text-xs text-muted tabular-nums">
                      {ago(item.since, now)}
                    </time>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <RecentActivity />
      </div>
    </div>
  );
}
