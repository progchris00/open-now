"use client";

/**
 * UI5-3: the dashboard's numbers. Each panel loads and fails on its own.
 * Today is compared with the same stretch of the same weekday last week.
 */
import Link from "next/link";

import { type AdminStats, useAdminStats } from "@/api/admin";
import { cn } from "@/lib/cn";

import { ErrorState, Skeleton } from "../ui/states";

const peso = (value: string | number) =>
  `₱${Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "Up 20% on last Tuesday" / "Same as" / "No orders to compare". */
export function compare(now: number, before: number, weekday: string): { text: string; tone: "up" | "down" | "flat" } {
  if (before === 0) return { text: now === 0 ? `Same as last ${weekday}` : `None by now last ${weekday}`, tone: now === 0 ? "flat" : "up" };
  const change = Math.round(((now - before) / before) * 100);
  if (change === 0) return { text: `Same as last ${weekday}`, tone: "flat" };
  return { text: `${change > 0 ? "Up" : "Down"} ${Math.abs(change)}% on last ${weekday}`, tone: change > 0 ? "up" : "down" };
}

const weekday = () => new Date().toLocaleDateString("en-PH", { weekday: "long", timeZone: "Asia/Manila" });

function Figure({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "up" | "down" | "flat" }) {
  return (
    <div className="grid content-start gap-0.5 px-4 py-3">
      <dt className="text-sm text-ad-muted">{label}</dt>
      <dd className="ad-num font-[family-name:var(--font-admin-heading)] text-[26px] leading-tight font-semibold">{value}</dd>
      {note && (
        <dd className={cn("text-xs", tone === "up" ? "text-ad-green" : tone === "down" ? "text-ad-amber-ink" : "text-ad-muted")}>
          {tone === "up" ? "▲ " : tone === "down" ? "▼ " : ""}
          {note}
        </dd>
      )}
    </div>
  );
}

export function TodayFigures({ stats }: { stats: AdminStats }) {
  const day = weekday();
  const orders = compare(stats.orders, stats.orders_last_week, day);
  const sales = compare(Number(stats.sales), Number(stats.sales_last_week), day);
  return (
    <dl
      aria-label="Today so far"
      className="grid grid-cols-2 overflow-hidden rounded-xl border border-ad-line bg-ad-surface max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(odd)]:border-r lg:grid-cols-4 lg:divide-x [&>*]:border-ad-line"
    >
      <Figure label="Orders today" value={stats.orders.toLocaleString("en-PH")} note={orders.text} tone={orders.tone} />
      <Figure label="Sales (delivered)" value={peso(stats.sales)} note={sales.text} tone={sales.tone} />
      <Figure
        label="Average delivery"
        value={stats.delivery_minutes === null ? "–" : `${Math.round(stats.delivery_minutes)} min`}
        note="From order to door, today"
      />
      <Figure
        label="Cancelled or failed"
        value={stats.cancelled_share === null ? "–" : `${Math.round(stats.cancelled_share * 100)}%`}
        note="Of today's orders"
        tone={stats.cancelled_share !== null && stats.cancelled_share >= 0.1 ? "down" : "flat"}
      />
    </dl>
  );
}

const H = 120;

/** Today's orders per hour as bars, last week's as a line, both 0–23 h. */
export function HourChart({ today, lastWeek, now = new Date().getHours() }: { today: number[]; lastWeek: number[]; now?: number }) {
  const top = Math.max(1, ...today, ...lastWeek);
  const y = (n: number) => H - (n / top) * H;
  const w = 24 * 20;
  const line = lastWeek.map((n, h) => `${h === 0 ? "M" : "L"}${h * 20 + 10},${y(n)}`).join(" ");
  const busiest = today.indexOf(Math.max(...today));
  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${w} ${H + 20}`} className="h-44 w-full" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2={w} y1={H} y2={H} className="stroke-ad-line" />
        {today.map((n, h) => (
          <rect key={h} x={h * 20 + 3} y={y(n)} width="14" height={H - y(n)} rx="1.5" className={h > now ? "fill-ad-line" : "fill-ad-green"} />
        ))}
        <path d={line} fill="none" className="stroke-ad-muted [stroke-dasharray:4_3] [stroke-width:1.5]" />
        {[0, 6, 12, 18].map((h) => (
          <text key={h} x={h * 20 + 10} y={H + 16} textAnchor="middle" className="fill-ad-muted text-[11px]">
            {h === 0 ? "12am" : h === 12 ? "12pm" : h < 12 ? `${h}am` : `${h - 12}pm`}
          </text>
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ad-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-ad-green" /> Today
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0 w-4 border-t-2 border-dashed border-ad-muted" /> Same day last week
        </span>
        {today.some(Boolean) && <span>Busiest so far: {busiest}:00–{busiest + 1}:00</span>}
      </figcaption>
      <table className="sr-only">
        <caption>Orders per hour, today and the same day last week</caption>
        <thead>
          <tr>
            <th scope="col">Hour</th>
            <th scope="col">Today</th>
            <th scope="col">Last week</th>
          </tr>
        </thead>
        <tbody>
          {today.map((n, h) => (
            <tr key={h}>
              <th scope="row">{`${h}:00`}</th>
              <td>{n}</td>
              <td>{lastWeek[h] ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function Panel({
  id,
  title,
  children,
  link,
  className,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
  link?: { href: string; label: string };
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("grid content-start gap-3 rounded-xl border border-ad-line bg-ad-surface p-4", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={id} className="text-[17px] font-bold">
          {title}
        </h2>
        {link && (
          <Link href={link.href} className="text-sm font-semibold text-ad-green hover:underline">
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** UI6-4: each piece reads the same (shared, cached) stats query and loads on its own. */
export function FiguresStrip() {
  const stats = useAdminStats();
  if (stats.isPending) return <Skeleton label="Loading today's numbers" lines={2} />;
  if (stats.isError) return <ErrorState message="Today's numbers could not be loaded." onRetry={() => void stats.refetch()} />;
  return <TodayFigures stats={stats.data} />;
}

function Pending({ data, children }: { data: AdminStats | undefined; children: (s: AdminStats) => React.ReactNode }) {
  return data ? children(data) : <Skeleton label="Loading" lines={3} />;
}

export function HourPanel() {
  const { data } = useAdminStats();
  return (
    <Panel id="per-hour" title="Orders per hour" link={{ href: "/admin/reports", label: "Reports" }}>
      <Pending data={data}>{(s) => <HourChart today={s.per_hour} lastWeek={s.per_hour_last_week} />}</Pending>
    </Panel>
  );
}

export function TopShopsPanel() {
  const { data } = useAdminStats();
  return (
    <Panel id="top-shops" title="Top shops today" link={{ href: "/admin/shops-today", label: "Today's shops" }}>
      <Pending data={data}>
        {(s) =>
          s.top_shops.length === 0 ? (
            <p className="text-ad-muted">No orders yet today.</p>
          ) : (
            <ol className="grid gap-2">
              {s.top_shops.map((shop, i) => (
                <li key={shop.id} className="flex items-baseline justify-between gap-3">
                  <span>
                    <span className="ad-num mr-2 text-ad-muted">{i + 1}</span>
                    {shop.name}
                  </span>
                  <span className="ad-num font-semibold">{shop.orders}</span>
                </li>
              ))}
            </ol>
          )
        }
      </Pending>
    </Panel>
  );
}

function Money({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-sm text-ad-muted">{label}</dt>
      <dd className={cn("ad-num text-[22px] font-semibold", warn && "text-ad-amber-ink")}>{value}</dd>
      {note && <dd className="text-sm text-ad-muted">{note}</dd>}
    </div>
  );
}

export function CashPanel({ className }: { className?: string }) {
  const { data } = useAdminStats();
  return (
    <Panel id="money-now" title="Cash & payments" link={{ href: "/admin/money", label: "Open cash & payments" }} className={className}>
      <Pending data={data}>
        {(s) => (
          <dl className="grid gap-4 sm:grid-cols-3 sm:divide-x sm:divide-ad-line">
            <Money
              label="Cash riders carry now"
              value={peso(s.cash_with_riders)}
              note={`${s.riders_online} ${s.riders_online === 1 ? "rider" : "riders"} online`}
            />
            <Money label="Bills collected this month" value={peso(s.bills_collected_this_month)} />
            <Money label="Bills still open" value={peso(s.bills_due)} warn={Number(s.bills_due) > 0} />
          </dl>
        )}
      </Pending>
    </Panel>
  );
}
