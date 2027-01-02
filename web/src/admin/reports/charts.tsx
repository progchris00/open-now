"use client";

/**
 * UI23-4 Recharts wrappers for Reports. Colours are the admin tokens (CSS
 * variables), so light and dark both work. Each chart sits in a min-w-0 box
 * with a fixed height and a ResponsiveContainer, so phones never scroll
 * sideways. Charts are pictures only (aria-hidden): every card also has a
 * takeaway sentence and a data table.
 */
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const TOKENS = {
  green: "--ad-green",
  blue: "--ad-blue",
  amber: "--ad-amber",
  red: "--ad-red",
  muted: "--ad-muted",
  ink: "--ad-ink",
} as const;

/** SVG fill/stroke attributes can't read CSS variables: resolve the admin tokens (light or dark). */
function token(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const root = document.querySelector("[data-admin]") ?? document.documentElement;
  return getComputedStyle(root).getPropertyValue(name).trim() || fallback;
}

export const COLORS: Record<keyof typeof TOKENS, string> = new Proxy({} as Record<keyof typeof TOKENS, string>, {
  get: (_, key: string) => token(TOKENS[key as keyof typeof TOKENS] ?? TOKENS.ink, "#555"),
});
export type ColorName = keyof typeof TOKENS;

export type Series = { key: string; label: string; color: ColorName; stack?: string; kind?: "bar" | "line" | "area" };

const axis = () => ({ stroke: token("--ad-muted", "#666"), fontSize: 12, tickLine: false });
const tooltip = {
  contentStyle: { background: "var(--color-ad-surface)", border: "1px solid var(--color-ad-line)", borderRadius: 12, color: "var(--color-ad-ink)" },
  labelStyle: { color: "var(--color-ad-ink)", fontWeight: 600 },
};

function Frame({ height = 260, children }: { height?: number; children: React.ReactElement }) {
  return (
    <div aria-hidden="true" className="min-w-0" data-chart>
      <ResponsiveContainer width="100%" height={height} minWidth={0}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

/** Bars, lines and areas over the periods (stacked when series share a stack). */
export function TimeChart({
  data,
  x,
  series,
  format,
  target,
  domain,
}: {
  data: Record<string, unknown>[];
  x: string;
  series: Series[];
  format?: (value: number) => string;
  target?: { value: number; label: string };
  domain?: [number, number];
}) {
  const points = (key: string) => data.filter((row) => row[key] !== null && row[key] !== undefined).length;
  return (
    <Frame>
      <ComposedChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={token("--ad-line", "#ddd")} vertical={false} />
        <XAxis dataKey={x} {...axis()} minTickGap={16} />
        <YAxis {...axis()} width={56} tickFormatter={format} allowDecimals={false} domain={domain} />
        <Tooltip {...tooltip} formatter={(value) => (format ? format(Number(value)) : String(value))} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 13 }} />}
        {target && (
          <ReferenceLine y={target.value} stroke={COLORS.amber} strokeDasharray="4 4" label={{ value: target.label, fontSize: 12, fill: COLORS.muted }} />
        )}
        {series.map((s) =>
          s.kind === "line" ? (
            <Line key={s.key} dataKey={s.key} name={s.label} stroke={COLORS[s.color]} strokeWidth={2} dot={points(s.key) <= 14} connectNulls type="monotone" />
          ) : s.kind === "area" ? (
            <Area key={s.key} dataKey={s.key} name={s.label} stroke={COLORS[s.color]} fill={COLORS[s.color]} fillOpacity={0.15} type="monotone" />
          ) : (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[s.color]} stackId={s.stack} radius={s.stack ? 0 : [4, 4, 0, 0]} maxBarSize={36} />
          ),
        )}
      </ComposedChart>
    </Frame>
  );
}

/** Ranked bars (top shops, areas, riders). */
export function RankChart({
  data,
  value,
  color = "green",
  format,
}: {
  data: { name: string }[];
  value: string;
  color?: ColorName;
  format?: (v: number) => string;
}) {
  return (
    <Frame height={Math.max(160, data.length * 32 + 24)}>
      <BarChart accessibilityLayer={false} data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={token("--ad-line", "#ddd")} horizontal={false} />
        <XAxis type="number" {...axis()} tickFormatter={format} allowDecimals={false} />
        <YAxis type="category" dataKey="name" {...axis()} width={112} tickFormatter={(name: string) => (name.length > 15 ? `${name.slice(0, 14)}…` : name)} />
        <Tooltip {...tooltip} formatter={(v) => (format ? format(Number(v)) : String(v))} />
        <Bar dataKey={value} fill={COLORS[color]} radius={[0, 4, 4, 0]} maxBarSize={22} />
      </BarChart>
    </Frame>
  );
}

/** Shares of a whole (how orders ended, cash vs online). */
export function ShareChart({ data }: { data: { name: string; value: number; color: ColorName }[] }) {
  return (
    <Frame height={220}>
      <PieChart accessibilityLayer={false}>
        <Tooltip {...tooltip} />
        <Legend wrapperStyle={{ fontSize: 13 }} />
        <Pie rootTabIndex={-1} data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.name} fill={COLORS[d.color]} />
          ))}
        </Pie>
      </PieChart>
    </Frame>
  );
}

/** Orders by weekday × hour: darker is busier. */
export function HeatGrid({ heat }: { heat: number[][] }) {
  const max = Math.max(1, ...heat.flat());
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const LEVELS = ["bg-ad-raised", "bg-ad-green/20", "bg-ad-green/40", "bg-ad-green/60", "bg-ad-green/80", "bg-ad-green"];
  return (
    <div aria-hidden="true" className="min-w-0 overflow-x-auto">
      <div className="grid min-w-[36rem] grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] gap-0.5 text-xs text-ad-muted">
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="text-center">
            {h % 3 === 0 ? h : ""}
          </span>
        ))}
        {heat.map((row, d) => [
          <span key={`d${d}`}>{DAYS[d]}</span>,
          ...row.map((n, h) => <span key={`${d}-${h}`} className={`h-5 rounded-sm ${LEVELS[n === 0 ? 0 : Math.ceil((n / max) * 5)]}`} />),
        ])}
      </div>
    </div>
  );
}
