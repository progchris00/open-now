"use client";

/**
 * UI5-3: the dashboard's numbers. Each panel loads and fails on its own.
 * Today is compared with the same stretch of the same weekday last week.
 */
import Link from "next/link";

import { type AdminStats, type FigureValue, useAdminStats, useDashboardPreference, useFigures, useFigureValues } from "@/api/admin";
import { cn } from "@/lib/cn";

import { ErrorState, Skeleton } from "../ui/states";
import { type CashKey, COMPARE_NOTE, DEFAULT_CASH, DEFAULT_FIGURES, type FigureKey, labelOf } from "./figures";

const amount = (value: string | number) =>
  Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** UI7-6: the peso sign gets its own span and a little room, so it never looks squeezed. */
function Peso({ value }: { value: string | number }) {
  return (
    <>
      <span className="mr-0.5 font-medium">₱</span>
      {amount(value)}
    </>
  );
}

/** "Up 20% on last Tuesday" / "Same as" / "No orders to compare". */
export function compare(now: number, before: number, weekday: string): { text: string; tone: "up" | "down" | "flat" } {
  if (before === 0) return { text: now === 0 ? `Same as last ${weekday}` : `None by now last ${weekday}`, tone: now === 0 ? "flat" : "up" };
  const change = Math.round(((now - before) / before) * 100);
  if (change === 0) return { text: `Same as last ${weekday}`, tone: "flat" };
  return { text: `${change > 0 ? "Up" : "Down"} ${Math.abs(change)}% on last ${weekday}`, tone: change > 0 ? "up" : "down" };
}

const weekday = () => new Date().toLocaleDateString("en-PH", { weekday: "long", timeZone: "Asia/Manila" });

type Tone = "up" | "down" | "flat";

/** UI42-2: warn marks a figure that asks for action (amber tile); tone is only the trend. */
function Figure({ label, value, note, tone, warn }: { label: string; value: React.ReactNode; note?: string; tone?: Tone; warn?: boolean }) {
  return (
    <div
      data-figure
      data-warn={warn || undefined}
      className={cn("relative grid min-w-0 content-start gap-1 overflow-hidden rounded-xl border border-ad-line bg-ad-surface px-4 py-3.5 max-sm:px-3", warn && "border-ad-amber/40 bg-ad-amber-soft before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-ad-amber")}
    >
      <dt className="text-sm text-ad-muted">{label}</dt>
      <dd className="ad-num text-[22px] leading-tight font-extrabold tracking-tight break-words @2xl:text-[28px]">{value}</dd>
      {note && (
        <dd className={cn("text-xs", tone === "up" ? "text-ad-green" : tone === "down" ? "text-ad-amber-ink" : "text-ad-muted")}>
          {tone === "up" ? "▲ " : tone === "down" ? "▼ " : ""}
          {note}
        </dd>
      )}
    </div>
  );
}

const pct = (share: number | null) => (share === null ? "–" : `${Math.round(share * 100)}%`);

/** UI7-6: every figure an admin may choose, from one stats call. */
function figureOf(key: FigureKey, s: AdminStats, day: string): { value: React.ReactNode; note?: string; tone?: Tone; warn?: boolean } {
  switch (key) {
    case "orders": {
      const c = compare(s.orders, s.orders_last_week, day);
      return { value: s.orders.toLocaleString("en-PH"), note: c.text, tone: c.tone };
    }
    case "sales": {
      const c = compare(Number(s.sales), Number(s.sales_last_week), day);
      return { value: <Peso value={s.sales} />, note: c.text, tone: c.tone };
    }
    case "delivery_minutes":
      return { value: s.delivery_minutes === null ? "–" : `${Math.round(s.delivery_minutes)} min`, note: "From order to door, today" };
    case "cancelled_share":
      return {
        value: pct(s.cancelled_share),
        note: "Of today's orders",
        tone: s.cancelled_share !== null && s.cancelled_share >= 0.1 ? "down" : "flat",
        warn: s.cancelled_share !== null && s.cancelled_share >= 0.1,
      };
    case "avg_order_value":
      return { value: s.avg_order_value === null ? "–" : <Peso value={s.avg_order_value} />, note: "Delivered orders today" };
    case "open_orders":
      return { value: s.open_orders.toLocaleString("en-PH"), note: "Right now" };
    case "waiting_for_rider":
      return {
        value: s.waiting_for_rider.toLocaleString("en-PH"),
        note: "Right now",
        tone: s.waiting_for_rider > 0 ? "down" : "flat",
        warn: s.waiting_for_rider > 0,
      };
    case "riders_online":
      return { value: s.riders_online.toLocaleString("en-PH"), note: "Right now" };
    case "new_customers":
      return { value: s.new_customers.toLocaleString("en-PH"), note: "First order today" };
    case "repeat_rate":
      return { value: pct(s.repeat_rate), note: "Ordered more than once, last 30 days" };
    case "slowest_area":
      return s.slowest_area
        ? {
            value: s.slowest_area,
            note: `${s.slowest_area_minutes} min typical wait for a rider today`,
            tone: (s.slowest_area_minutes ?? 0) > 15 ? "down" : "flat",
            warn: (s.slowest_area_minutes ?? 0) > 15,
          }
        : { value: "–", note: "No rider waits yet today" };
  }
}

/*
 * UI7-7: columns follow the strip's own width (container queries), not the
 * screen's: beside the side column a 1280 px screen leaves ~600 px, where
 * four money figures would be squeezed.
 */
const COLS: Record<number, string> = {
  2: "",
  3: "@xl:grid-cols-3",
  4: "@2xl:grid-cols-4",
  5: "@xl:grid-cols-3",
  6: "@xl:grid-cols-3",
};

/** UI8-5: a custom figure's value as text (and a node for money), with its comparison. */
export function customValue(
  v: Pick<FigureValue, "value" | "previous" | "kind">,
  compare: string,
): { text: string; node: React.ReactNode; note?: string; tone?: Tone } {
  const num = v.value === null || v.value === undefined ? null : Number(v.value);
  const text =
    num === null
      ? "–"
      : v.kind === "money"
        ? `₱${amount(num)}`
        : v.kind === "percent"
          ? `${Math.round(num * 100)}%`
          : v.kind === "minutes"
            ? `${Math.round(num)} min`
            : num.toLocaleString("en-PH");
  const node = num !== null && v.kind === "money" ? <Peso value={num} /> : text;
  const before = v.previous === null || v.previous === undefined ? null : Number(v.previous);
  if (num === null || before === null || !COMPARE_NOTE[compare]) return { text, node, note: undefined };
  if (before === 0) return { text, node, note: `${num > 0 ? "▲ new" : "Same"} ${COMPARE_NOTE[compare]}`, tone: num > 0 ? "up" : "flat" };
  const change = Math.round(((num - before) / before) * 100);
  const tone: Tone = change > 0 ? "up" : change < 0 ? "down" : "flat";
  const sign = change > 0 ? "▲" : change < 0 ? "▼" : "=";
  return { text, node, note: `${sign} ${Math.abs(change)}% ${COMPARE_NOTE[compare]}`, tone };
}

type Custom = Record<string, { label: string; node: React.ReactNode; note?: string; tone?: Tone; warn?: boolean }>;

/** UI8-5: names, comparisons and values of this admin's chosen custom figures. */
function useCustom(keys: string[]): Custom {
  const wanted = keys.some((k) => k.startsWith("custom:"));
  const figures = useFigures(wanted);
  const values = useFigureValues(wanted);
  const out: Custom = {};
  for (const f of figures.data ?? []) {
    const v = values.data?.find((row) => row.id === f.id);
    const shown = v ? customValue(v, f.compare ?? "none") : { node: "…", text: "…" };
    const n = v && v.value !== null ? Number(v.value) : null;
    const warn =
      n !== null && ((f.warn_above != null && n > Number(f.warn_above)) || (f.warn_below != null && n < Number(f.warn_below)));
    out[`custom:${f.id}`] = { label: f.name, node: shown.node, note: "note" in shown ? shown.note : undefined, tone: "tone" in shown ? shown.tone : undefined, warn };
  }
  return out;
}

export function TodayFigures({ stats, keys = DEFAULT_FIGURES, custom = {} }: { stats: AdminStats; keys?: string[]; custom?: Custom }) {
  const day = weekday();
  return (
    // UI43-6: a card per figure, separated by a gap.
    <div className="@container">
      <dl aria-label="Today so far" className={cn("grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 max-sm:gap-2", COLS[keys.length] ?? "@2xl:grid-cols-4")}>
        {keys.map((key) => {
          if (key.startsWith("custom:")) {
            const c = custom[key];
            return c ? <Figure key={key} label={c.label} value={c.node} note={c.note} tone={c.warn ? "down" : c.tone} warn={c.warn} /> : null;
          }
          const f = figureOf(key as FigureKey, stats, day);
          return <Figure key={key} label={labelOf(key)} value={f.value} note={f.note} tone={f.tone} warn={f.warn} />;
        })}
      </dl>
    </div>
  );
}

const H = 120;

/* Bar centres of 0, 6, 12 and 18 h, as whole Tailwind classes. */
const HOUR_LABELS = [
  { text: "12am", at: "left-[2.08%]" },
  { text: "6am", at: "left-[27.08%]" },
  { text: "12pm", at: "left-[52.08%]" },
  { text: "6pm", at: "left-[77.08%]" },
];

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
      </svg>
      {/* UI10-10: labels in HTML, so the stretched chart never squashes them. */}
      <div aria-hidden="true" className="relative -mt-6 h-4 text-[11px] text-ad-muted">
        {HOUR_LABELS.map(({ text, at }) => (
          <span key={text} className={cn("absolute -translate-x-1/2", at)}>
            {text}
          </span>
        ))}
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ad-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-ad-green" /> Today
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0 w-4 border-t-2 border-dashed border-ad-muted" /> Same day last week
        </span>
        {today.some(Boolean) && <span>Busiest so far: {busiest}:00–{busiest + 1}:00</span>}
      </figcaption>
      {/* UI7-7: tables ignore sr-only's 1px width, so the wrapper hides it. */}
      <div className="sr-only">
        <table>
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
      </div>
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
  const pref = useDashboardPreference();
  const keys: string[] = pref.data?.figures ?? DEFAULT_FIGURES;
  const custom = useCustom(keys);
  if (stats.isPending || pref.isPending) return <Skeleton label="Loading today's numbers" lines={2} />;
  if (stats.isError) return <ErrorState message="Today's numbers could not be loaded." onRetry={() => void stats.refetch()} />;
  return <TodayFigures stats={stats.data} keys={keys} custom={custom} />;
}

function Pending({ data, children }: { data: AdminStats | undefined; children: (s: AdminStats) => React.ReactNode }) {
  return data ? children(data) : <Skeleton label="Loading" lines={3} />;
}

export function HourPanel({ className }: { className?: string }) {
  const { data } = useAdminStats();
  return (
    <Panel id="per-hour" title="Orders per hour" link={{ href: "/admin/reports", label: "Reports" }} className={className}>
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

function Money({ label, value, note, warn }: { label: string; value: React.ReactNode; note?: string; warn?: boolean }) {
  return (
    <div className="grid content-start gap-0.5">
      <dt className="text-sm text-ad-muted">{label}</dt>
      <dd className={cn("ad-num text-[22px] font-semibold tracking-tight", warn && "text-ad-amber-ink")}>{value}</dd>
      {note && <dd className="text-sm text-ad-muted">{note}</dd>}
    </div>
  );
}

function cashOf(key: CashKey, s: AdminStats): { value: React.ReactNode; note?: string; warn?: boolean } {
  switch (key) {
    case "cash_with_riders":
      return { value: <Peso value={s.cash_with_riders} />, note: `${s.riders_online} ${s.riders_online === 1 ? "rider" : "riders"} online` };
    case "bills_collected_this_month":
      return { value: <Peso value={s.bills_collected_this_month} /> };
    case "bills_due":
      return { value: <Peso value={s.bills_due} />, warn: Number(s.bills_due) > 0 };
    case "bills_overdue":
      return {
        value: <Peso value={s.bills_overdue} />,
        note: `${s.bills_overdue_count} ${s.bills_overdue_count === 1 ? "bill" : "bills"}`,
        warn: s.bills_overdue_count > 0,
      };
    case "payments_to_check":
      return { value: s.payments_to_check.toLocaleString("en-PH"), note: "Online payments", warn: s.payments_to_check > 0 };
    case "refunds_this_month":
      return { value: <Peso value={s.refunds_this_month} /> };
  }
}

const CASH_COLS: Record<number, string> = { 1: "", 2: "@sm:grid-cols-2", 3: "@lg:grid-cols-3", 4: "@sm:grid-cols-2 @2xl:grid-cols-4" };

export function CashPanel({ className }: { className?: string }) {
  const { data } = useAdminStats();
  const pref = useDashboardPreference();
  const keys: string[] = pref.data?.cash ?? DEFAULT_CASH;
  const custom = useCustom(keys);
  return (
    <Panel id="money-now" title="Cash & payments" link={{ href: "/admin/money", label: "Open cash & payments" }} className={className}>
      <Pending data={pref.isPending ? undefined : data}>
        {(s) => (
          <div className="@container">
          <dl className={cn("grid gap-4", CASH_COLS[keys.length])}>
            {keys.map((key) => {
              if (key.startsWith("custom:")) {
                const c = custom[key];
                return c ? <Money key={key} label={c.label} value={c.node} note={c.note} warn={c.warn} /> : null;
              }
              const c = cashOf(key as CashKey, s);
              return <Money key={key} label={labelOf(key)} value={c.value} note={c.note} warn={c.warn} />;
            })}
          </dl>
          </div>
        )}
      </Pending>
    </Panel>
  );
}
