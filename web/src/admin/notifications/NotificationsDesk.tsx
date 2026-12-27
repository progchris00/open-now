"use client";

/**
 * UI27-2: every notification in one place. "Needs you" as specific cards,
 * then the activity in plain words, grouped by day (Manila), with New since
 * your last look. Show narrows to New or a kind; search and dates as on the
 * other list pages; 50 at a time.
 */
import { Bell, Bike, ClipboardList, type LucideIcon, MapPin, MessageSquare, ShieldCheck, Sparkles, Store, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { useAdminCounts, useAudit } from "@/api/admin";
import { DateRangeInput } from "@/components/ui/date-range-input";

import { groupOf, KINDS, ofKind, phrase } from "../audit/words";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { PageHeader } from "../ui/page-header";
import { KindIcon, NeedIcon } from "../ui/kind-icon";
import { formatPhone } from "../ui/phone";
import { ErrorState, Skeleton } from "../ui/states";
import { FilterRail, ShowFilter } from "../ui/tracker";
import { actionable, ago, markSeen, readSeen } from "./shared";

const KIND_ICONS: Record<string, LucideIcon> = {
  order: ClipboardList,
  shop: Store,
  rider: Bike,
  money: Wallet,
  area: MapPin,
  security: ShieldCheck,
  talk: MessageSquare,
};

const STEP = 50;
const MAX = 500; // the audit API's own limit

const manilaDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));
const dayHeading = (day: string, today: string, yesterday: string) =>
  day === today
    ? "Today"
    : day === yesterday
      ? "Yesterday"
      : new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${day}T00:00:00Z`));
const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).toUpperCase();

export function NotificationsDesk() {
  const counts = useAdminCounts();
  const [limit, setLimit] = useState(STEP);
  // One extra tells us whether there is more.
  const activity = useAudit("", true, { limit: Math.min(limit + 1, MAX) });
  const [seen, setSeen] = useState<number>(() => (typeof window === "undefined" ? Infinity : readSeen()));
  // Read once on load (render stays pure); live refreshes re-render with it.
  const [now] = useState(() => Date.now());
  const [show, setShow] = useState("all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const rows = useMemo(() => (activity.data ?? []).slice(0, limit), [activity.data, limit]);
  const more = (activity.data?.length ?? 0) > limit;
  const isNew = (when: string) => Date.parse(when) > seen;
  const matches = (r: (typeof rows)[number]) => {
    const words = `${phrase(r)} ${r.who_label ?? ""} ${r.who_phone ?? ""} ${r.target_label ?? ""}`.toLowerCase();
    const day = manilaDay(r.when);
    return (!q.trim() || words.includes(q.trim().toLowerCase())) && (!from || day >= from) && (!to || day <= to);
  };
  const inShow = (r: (typeof rows)[number], value: string) => (value === "new" ? isNew(r.when) : value === "all" ? true : ofKind(r.what, value));
  const shown = rows.filter((r) => matches(r) && inShow(r, show));

  const today = manilaDay(new Date(now).toISOString());
  const yesterday = manilaDay(new Date(now - 86_400_000).toISOString());
  const groups: [string, typeof shown][] = [];
  for (const r of shown) {
    const day = manilaDay(r.when);
    const last = groups[groups.length - 1];
    if (last && last[0] === day) last[1].push(r);
    else groups.push([day, [r]]);
  }

  const needs = actionable(counts.data);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Notifications"
        description="What needs you, and what happened in your console."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              if (markSeen()) setSeen(Date.now());
            }}
          >
            Mark all as seen
          </Button>
        }
      />

      <section aria-labelledby="needs-heading" className="grid gap-3">
        <h2 id="needs-heading" className="text-[19px] font-bold">
          Needs you
        </h2>
        {counts.isError && !counts.data ? (
          <ErrorState message="What needs you could not be loaded." onRetry={() => void counts.refetch()} />
        ) : !counts.data ? (
          <Skeleton label="Loading what needs you" lines={2} />
        ) : needs.length === 0 ? (
          <p className="text-ad-muted">Nothing needs you right now.</p>
        ) : (
          <ul aria-label="Needs you" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {needs.map((n) => {
              const count = counts.data[n.key];
              return (
                <li key={n.key}>
                  <Link
                    href={n.href}
                    className="flex min-h-16 items-center gap-3 rounded-xl border border-ad-amber/40 bg-ad-amber-soft p-4 text-ad-ink hover:brightness-[0.98]"
                  >
                    <NeedIcon need={n.key} size="lg" />
                    <span className="ad-num text-[28px] leading-none font-bold text-ad-amber-ink">{count}</span>
                    <span className="font-semibold">{count === 1 ? n.one : n.many}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="activity-heading" className="grid gap-3">
        <h2 id="activity-heading" className="text-[19px] font-bold">
          Activity
        </h2>
        <FilterRail
          filters={
            <ShowFilter
              value={show}
              onChange={setShow}
              options={[
                { value: "all", label: "All", icon: Bell, count: rows.filter(matches).length },
                { value: "new", label: "New only", icon: Sparkles, count: rows.filter((r) => matches(r) && isNew(r.when)).length },
                ...KINDS.filter((k) => k.value !== "all").map((k) => ({
                  value: k.value,
                  label: k.label,
                  icon: KIND_ICONS[k.value],
                  count: rows.filter((r) => matches(r) && ofKind(r.what, k.value)).length,
                })),
              ]}
            />
          }
          search={
            <Input type="search" aria-label="Search notifications" placeholder="Who, what or which shop" value={q} onChange={(e) => setQ(e.target.value)} />
          }
          active={from || to ? 1 : 0}
          onClear={() => {
            setFrom("");
            setTo("");
          }}
          bar={
            <Field label="Dates">
              <DateRangeInput
                tone="admin"
                from={from}
                to={to}
                onChange={(a, b) => {
                  setFrom(a);
                  setTo(b);
                }}
              />
            </Field>
          }
        >
          {activity.isError ? (
            <ErrorState message="Activity could not be loaded." onRetry={() => void activity.refetch()} />
          ) : !activity.data ? (
            <Skeleton label="Loading activity" lines={6} />
          ) : groups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ad-line p-6 text-center text-ad-muted">Nothing here for these filters.</p>
          ) : (
            <div className="grid gap-5">
              {groups.map(([day, list]) => (
                <section key={day} aria-labelledby={`day-${day}`} className="grid gap-2">
                  <h3 id={`day-${day}`} className="text-sm font-semibold text-ad-muted">
                    {dayHeading(day, today, yesterday)}
                  </h3>
                  <ul className="grid divide-y divide-ad-line rounded-xl border border-ad-line bg-ad-surface">
                    {list.map((r) => {
                      const words = phrase(r);
                      const fresh = isNew(r.when);
                      return (
                        <li key={r.id} aria-label={words} className={fresh ? "ad-flash" : undefined}>
                          <Link href={`/admin/audit?open=audit-${r.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-ad-raised">
                            <KindIcon group={groupOf(r.what)} />
                            <span className="grid min-w-0 flex-1 gap-0.5">
                              <span className="flex items-start gap-2">
                                {fresh && <span className="mt-0.5 shrink-0 rounded-full bg-ad-green-soft px-1.5 text-xs font-bold text-ad-green">New</span>}
                                <span className="min-w-0 font-semibold wrap-anywhere">{words}</span>
                              </span>
                              <span className="text-sm text-ad-muted">
                                {(r.who_phone ? formatPhone(r.who_phone) : r.who_label) || "System"} · {clock(r.when)} · {ago(r.when, now)}
                              </span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              {more && (
                <Button
                  variant="secondary"
                  className="justify-self-center"
                  disabled={activity.isFetching}
                  onClick={() => setLimit((l) => Math.min(l + STEP, MAX))}
                >
                  Show more
                </Button>
              )}
            </div>
          )}
        </FilterRail>
      </section>
    </div>
  );
}
