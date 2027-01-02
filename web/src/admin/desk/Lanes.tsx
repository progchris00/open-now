"use client";

/**
 * UI43-3 The Now board's lanes: what needs a person, side by side on wide
 * screens and stacked on phones. Waiting for a rider (orders, oldest first),
 * waiting for approval (shops and riders, oldest first) and problems
 * (complaints, payments to check, overdue bills). Each lane loads and fails
 * on its own; its count is amber above zero; every row opens its item.
 */
import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useId, useState } from "react";

import { useAdminCounts, useAdminRiders, useAdminShops, useDispatchList } from "@/api/admin";
import { waited } from "@/features/admin/ui/status";
import { cn } from "@/lib/cn";

import { QUEUES } from "../shell/routes";
import { ErrorState, Skeleton } from "../ui/states";
import { SLOW_MINUTES } from "./WaitsPanel";

const SHOWN = 5;

function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

function Lane({ title, count, children, more }: { title: string; count: number | null; children: ReactNode; more?: { href: string; label: string } }) {
  const id = useId();
  const warn = count !== null && count > 0;
  return (
    <section aria-labelledby={id} className="grid min-w-0 content-start gap-3 rounded-xl border border-ad-line bg-ad-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 id={id} className="pt-1 text-[17px] font-bold">
          {title}
        </h2>
        {/* UI84-8: a new value remounts the number, so it pops once (reduced motion: no pop). */}
        <span
          key={count ?? "none"}
          data-warn={warn || undefined}
          className={cn("ad-num ad-bump inline-block text-[34px] leading-none font-extrabold", warn ? "text-ad-amber-ink" : "text-ad-muted")}
        >
          {count === null ? "–" : count}
        </span>
      </div>
      {children}
      {more && (
        <Link href={more.href} className="justify-self-start text-sm font-semibold text-ad-green hover:underline">
          {more.label}
        </Link>
      )}
    </section>
  );
}

function Quiet() {
  return (
    <p className="flex items-center gap-2 rounded-lg bg-ad-green-soft px-3 py-2.5 font-semibold text-ad-green">
      <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
      Nothing waiting.
    </p>
  );
}

function Row({ href, lead, title, detail, age, late }: { href: string; lead?: string; title: string; detail?: string; age: string; late: boolean }) {
  return (
    <li>
      <Link href={href} className="flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-ad-raised">
        {lead && <span className="ad-num w-14 shrink-0 font-bold">{lead}</span>}
        <span className="grid min-w-0 flex-1">
          <span className="truncate font-semibold">{title}</span>
          {detail && <span className="truncate text-sm text-ad-muted">{detail}</span>}
        </span>
        <span className={cn("ad-num shrink-0 text-sm font-bold", late ? "text-ad-amber-ink" : "text-ad-muted")}>{age}</span>
      </Link>
    </li>
  );
}

const ROWS = "grid divide-y divide-ad-line overflow-hidden rounded-lg border border-ad-line";

function RiderLane({ now }: { now: number }) {
  const dispatch = useDispatchList();
  const waiting = (dispatch.data ?? []).filter((o) => o.needs_dispatch).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return (
    <Lane
      title="Waiting for a rider"
      count={dispatch.data ? waiting.length : null}
      more={waiting.length > SHOWN ? { href: "/admin/orders?view=needs_rider", label: `See all ${waiting.length}` } : undefined}
    >
      {dispatch.isPending ? (
        <Skeleton label="Loading orders waiting for a rider" lines={3} />
      ) : dispatch.isError ? (
        <ErrorState message="Waiting orders could not be loaded." onRetry={() => void dispatch.refetch()} />
      ) : waiting.length === 0 ? (
        <Quiet />
      ) : (
        <ol className={ROWS}>
          {waiting.slice(0, SHOWN).map((o) => (
            <Row
              key={o.id}
              href={`/admin/orders?view=needs_rider&open=order-${o.id}`}
              lead={`#${o.id}`}
              title={o.shop_name}
              detail={o.barangay || undefined}
              age={waited(o.created_at, now)}
              late={(now - Date.parse(o.created_at)) / 60_000 >= SLOW_MINUTES}
            />
          ))}
        </ol>
      )}
    </Lane>
  );
}

/** An approval waiting more than a day is late (the Approvals page's own target may be longer). */
const DAY = 24 * 60;

function ApprovalLane({ now }: { now: number }) {
  const shops = useAdminShops();
  const riders = useAdminRiders();
  const items = [
    ...(shops.data ?? [])
      .filter((s) => s.status === "pending")
      .map((s) => ({ key: `shop-${s.id}`, href: `/admin/approvals?tab=shops&open=shop-${s.id}`, title: s.name, detail: `Shop, ${s.area_name}`, since: s.created_at })),
    ...(riders.data ?? [])
      .filter((r) => r.status === "pending")
      .map((r) => ({
        key: `rider-${r.id}`,
        href: `/admin/approvals?tab=riders&open=rider-${r.id}`,
        title: r.name || r.mobile,
        detail: `Rider, ${r.area_name}`,
        since: r.created_at ?? "",
      })),
  ].sort((a, b) => a.since.localeCompare(b.since));
  const loading = shops.isPending || riders.isPending;
  const failed = shops.isError && riders.isError;
  return (
    <Lane
      title="Waiting for approval"
      count={loading || failed ? null : items.length}
      more={items.length > SHOWN ? { href: "/admin/approvals", label: `See all ${items.length}` } : undefined}
    >
      {loading ? (
        <Skeleton label="Loading approvals" lines={3} />
      ) : failed ? (
        <ErrorState message="Approvals could not be loaded." onRetry={() => void Promise.all([shops.refetch(), riders.refetch()])} />
      ) : items.length === 0 ? (
        <Quiet />
      ) : (
        <ol className={ROWS}>
          {items.slice(0, SHOWN).map((item) => (
            <Row
              key={item.key}
              href={item.href}
              title={item.title}
              detail={item.detail}
              age={item.since ? waited(item.since, now) : ""}
              late={Boolean(item.since) && (now - Date.parse(item.since)) / 60_000 > DAY}
            />
          ))}
        </ol>
      )}
    </Lane>
  );
}

const PROBLEMS = QUEUES.filter((q) => q.key === "complaints" || q.key === "payments" || q.key === "bills_overdue");

function ProblemLane() {
  const counts = useAdminCounts();
  const rows = PROBLEMS.map((q) => ({ ...q, count: counts.data?.[q.key] ?? 0 })).filter((q) => q.count > 0);
  const total = rows.reduce((sum, q) => sum + q.count, 0);
  return (
    <Lane title="Problems" count={counts.data ? total : null}>
      {counts.isPending ? (
        <Skeleton label="Loading problems" lines={3} />
      ) : counts.isError ? (
        <ErrorState message="Counts could not be loaded." onRetry={() => void counts.refetch()} />
      ) : rows.length === 0 ? (
        <Quiet />
      ) : (
        <ul className={ROWS}>
          {rows.map((q) => (
            <li key={q.key}>
              <Link href={q.href.split("?")[0]} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2 font-semibold hover:bg-ad-raised">
                {q.label}{" "}
                <span className="ad-num rounded-full bg-ad-amber-soft px-2 text-sm font-bold text-ad-amber-ink">{q.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Lane>
  );
}

export function Lanes() {
  const now = useNow();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[repeat(3,minmax(0,1fr))]">
      <RiderLane now={now} />
      <ApprovalLane now={now} />
      <ProblemLane />
    </div>
  );
}
