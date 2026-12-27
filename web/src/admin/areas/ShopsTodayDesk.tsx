"use client";

/**
 * UI4-6 / UI15-4 Today's shops. Summary cards (Open today, Open now, Closed
 * today, No answer yet, All shops) filter the table; the Location filter
 * covers every area, one area or a PSGC place. Cards, columns and filters
 * come from Settings → Today's shops view. A row opens the shop's day.
 * With one area chosen, the whole area can be paused or resumed.
 */
import { CalendarCheck, CalendarX, CircleHelp, DoorOpen, type LucideIcon, Store } from "lucide-react";
import { Bell, BellRing, MapPin, MessageSquare, Phone } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { usePauseArea, usePokeShop, usePokeShops, useShopsToday, useShopsTodayPref } from "@/api/admin";
import { type Area, useAreas } from "@/api/catalog";
import { errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";

import { MessageButton } from "../messages/MessageButton";
import { CheckInCalendar } from "./CheckInCalendar";
import { Badge, type Tone } from "../ui/badge";
import { adButton, Button, IconButton } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Input, Select } from "../ui/field";
import { LocationFilter, whereFrom, whereParams } from "../ui/LocationFilter";
import { Modal } from "../ui/modal";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { useToast } from "../ui/toast";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { PageHeader } from "../ui/page-header";
import { Can, useCan } from "../shell/useRole";

type Day = { date: string; answer: string | null };
type Row = {
  id: number;
  name: string;
  status: string;
  answer: string | null;
  reason: string;
  message: string;
  is_open: boolean;
  lat?: number;
  lng?: number;
  phone?: string;
  hours_today?: string;
  checked_in_at?: string | null;
  area_id?: number;
  area_name?: string;
  category?: string;
  barangay?: string;
  city?: string;
  province?: string;
  last_7?: Day[];
  last_28?: Day[];
  joined_on?: string;
  last_poke_at?: string | null;
  pokes_today?: number;
};

/** UI15-5: the same shop can be poked again after this many minutes (server default). */
const POKE_COOLDOWN_MIN = 15;
const minutesAgo = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));

/** UI5-1: a maps link for the shop's pin (opens the phone's map app). */
export const mapLink = (r: Pick<Row, "lat" | "lng">) =>
  r.lat === undefined || r.lng === undefined ? null : `https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}`;
export type Filter = "silent" | "open" | "closed" | "all";
/** UI15-4: the summary cards (also the table's filter). */
export type Card = "open_today" | "open_now" | "closed_today" | "no_answer" | "all";
export const CARD_LABELS: Record<Card, string> = {
  open_today: "Open today",
  open_now: "Open now",
  closed_today: "Closed today",
  no_answer: "No answer yet",
  all: "All shops",
};
/** UI20-5: icons for the Show filter. */
const CARD_ICONS: Record<Card, LucideIcon> = {
  no_answer: CircleHelp,
  open_now: DoorOpen,
  open_today: CalendarCheck,
  closed_today: CalendarX,
  all: Store,
};
export const CARD_HELP: Record<Card, string> = {
  open_today: "Answered usual or different hours",
  open_now: "Open at this minute",
  closed_today: "Answered closed today",
  no_answer: "Hasn't answered today's question",
  all: "Every shop in the location",
};
export function cardRows(rows: Row[], card: Card): Row[] {
  if (card === "open_today") return rows.filter((r) => r.answer === "usual" || r.answer === "different");
  if (card === "open_now") return rows.filter((r) => r.is_open);
  if (card === "closed_today") return rows.filter((r) => r.answer === "closed");
  if (card === "no_answer") return rows.filter((r) => !r.answer);
  return rows;
}
const OLD_SHOW: Record<string, Card> = { silent: "no_answer", open: "open_now", closed: "closed_today", all: "all" };

const ANSWERS: Record<string, [string, Tone]> = {
  usual: ["Usual hours", "green"],
  different: ["Different hours", "blue"],
  closed: ["Closed today", "neutral"],
};

export const PAUSE_REASONS = ["Typhoon or heavy rain", "Power outage", "Holiday", "Not enough riders", "Other"];

export function filterRows(rows: Row[], filter: Filter): Row[] {
  if (filter === "silent") return rows.filter((r) => !r.answer);
  if (filter === "open") return rows.filter((r) => r.is_open);
  if (filter === "closed") return rows.filter((r) => r.answer === "closed" || !r.is_open);
  return rows;
}

function PauseArea({ area }: { area: Area }) {
  const pause = usePauseArea();
  const confirm = useAdminConfirm();
  const toast = useToast();
  return (
    <div className="grid justify-items-end gap-1">
      {area.paused ? (
        <Button
          variant="secondary"
          disabled={pause.isPending}
          busy={pause.isPending}
          onClick={async () => {
            const answer = await confirm({
              title: `Resume ${area.name}?`,
              body: "Customers can order from its shops again.",
              confirmLabel: "Resume ordering",
              change: { before: "Paused", after: "Taking orders" },
            });
            if (!answer.ok) return;
            pause.mutate({ id: area.id, paused: false, reason: "" }, { onSuccess: () => toast(`${area.name}: ordering resumed`) });
          }}
        >
          Resume {area.name}
        </Button>
      ) : (
        <Button
          variant="danger"
          disabled={pause.isPending}
          busy={pause.isPending}
          onClick={async () => {
            const answer = await confirm({
              title: `Pause ordering in ${area.name}?`,
              body: "Customers see the reason and can't order until you resume.",
              confirmLabel: "Pause ordering",
              danger: true,
              change: { before: "Taking orders", after: "Paused" },
              reasons: PAUSE_REASONS,
            });
            if (!answer.ok || !answer.reason) return;
            pause.mutate({ id: area.id, paused: true, reason: answer.reason }, { onSuccess: () => toast(`${area.name}: ordering paused`) });
          }}
        >
          Pause {area.name}
        </Button>
      )}
      {pause.isError && (
        <p role="alert" className="text-sm text-ad-red">
          {errorMessage(pause.error, "The area could not be changed.")}
        </p>
      )}
    </div>
  );
}

export function ShopsTodayDesk() {
  const canPoke = useCan("dispatch");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const areas = useAreas();
  const pref = useShopsTodayPref();
  const where = whereFrom(params);
  const area = where.area ? areas.data?.find((a) => a.id === where.area) : undefined;
  const shops = useShopsToday(where);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [open, setOpen] = useState<Row | null>(null);
  const raw = params.get("show") ?? "";
  const card: Card = ((raw in CARD_LABELS ? raw : OLD_SHOW[raw]) as Card) || "no_answer";

  const go = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };

  const rows = useMemo(() => (shops.data ?? []) as Row[], [shops.data]);
  const cards = (pref.data?.cards ?? ["open_today", "open_now", "closed_today", "no_answer", "all"]) as Card[];
  const filters = pref.data?.filters ?? ["location", "search"];
  const narrowed = rows.filter(
    (r) =>
      (!query.trim() || `${r.name} ${r.barangay ?? ""} ${r.city ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())) &&
      (!category || r.category === category),
  );
  const shown = cardRows(narrowed, card);
  const categories = [...new Set(rows.map((r) => r.category).filter(Boolean))] as string[];

  const ALL: Record<string, Column<Row>> = {
    shop: { key: "shop", header: "Shop", cell: (r) => <span className="font-semibold">{r.name}</span>, sortBy: (r) => r.name },
    checkin: {
      key: "checkin",
      header: "Check-in",
      cell: (r) => {
        const answer = r.answer ? ANSWERS[r.answer] : null;
        return (
          <span
            className="inline-flex"
            title={[r.reason && `Private reason: ${r.reason}`, r.message && `Message: “${r.message}”`].filter(Boolean).join("\n") || undefined}
          >
            {answer ? <Badge tone={answer[1]}>{answer[0]}</Badge> : <Badge tone="amber">No answer yet</Badge>}
          </span>
        );
      },
    },
    hours: { key: "hours", header: "Hours today", cell: (r) => <span className="ad-num whitespace-nowrap">{r.hours_today ?? "—"}</span> },
    checked_in_at: {
      key: "checked_in_at",
      header: "Checked in at",
      cell: (r) => <span className="ad-num">{r.checked_in_at ? clock(r.checked_in_at) : "—"}</span>,
      sortBy: (r) => r.checked_in_at ?? "",
    },
    now: { key: "now", header: "Now", cell: (r) => <Badge tone={r.is_open ? "green" : "neutral"}>{r.is_open ? "Open" : "Closed"}</Badge> },
    reach: { key: "reach", header: "Reach", cell: (r) => <ReachIcons row={r} /> },
    poke: { key: "poke", header: "Poke", cell: (r) => (canPoke ? <PokeButton row={r} /> : null) },
    area: { key: "area", header: "Area", cell: (r) => r.area_name ?? "", sortBy: (r) => r.area_name ?? "" },
    barangay: { key: "barangay", header: "Barangay", cell: (r) => r.barangay ?? "", sortBy: (r) => r.barangay ?? "" },
    category: { key: "category", header: "Type", cell: (r) => r.category ?? "" },
  };
  const columns: Column<Row>[] = (
    pref.data?.columns ?? [{ key: "shop" }, { key: "checkin" }, { key: "hours" }, { key: "checked_in_at" }, { key: "now" }, { key: "reach" }]
  )
    .filter((c) => ALL[c.key])
    .map((c) => ({ ...ALL[c.key], header: c.label || ALL[c.key].header }));

  if (areas.isPending) return <Skeleton label="Loading areas" lines={5} />;
  if (areas.isError) return <ErrorState message="Areas could not be loaded." onRetry={() => void areas.refetch()} />;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Today's shops"
        description="Who checked in, who is open now, and who hasn't answered."
        actions={
          area && (
            <Can cap="operations">
              <PauseArea area={area} />
            </Can>
          )
        }
      />
      {area?.paused && (
        <p role="status" className="rounded-xl bg-ad-red-soft px-4 py-3 font-semibold text-ad-red">
          Ordering in {area.name} is paused. Customers see: “{area.pause_reason}”
        </p>
      )}
      <StatTiles
        label="Today at a glance"
        loading={!shops.data}
        tiles={cards.map((key) => {
          const n = cardRows(narrowed, key).length;
          return {
            key,
            label: CARD_LABELS[key],
            value: n,
            sub: key === "all" ? "in this location" : `of ${narrowed.length} shops`,
            tone: key === "no_answer" && n > 0 ? "amber" : "plain",
          };
        })}
      />
      <FilterRail
        filters={
          <>
            <ShowFilter
              value={card}
              onChange={(value) => go({ show: value === "no_answer" ? "" : value })}
              options={(["no_answer", "open_now", "open_today", "closed_today", "all"] as Card[]).map((key) => ({
                value: key,
                label: key === "all" ? "All" : CARD_LABELS[key],
                icon: CARD_ICONS[key],
                count: shops.data ? cardRows(narrowed, key).length : undefined,
              }))}
            />
          </>
        }
        // UI26: search · filter icon · Poke-all icon in one row.
        search={
          filters.includes("search") ? (
            <Input type="search" aria-label="Find a shop" placeholder="Shop or barangay" value={query} onChange={(e) => setQuery(e.target.value)} />
          ) : undefined
        }
        active={(where.area || where.province ? 1 : 0) + (category ? 1 : 0)}
        actions={(() => {
          const silent = narrowed.filter((r) => !r.answer);
          return canPoke && silent.length > 0 && cards.includes("no_answer") ? <PokeAll rows={silent} /> : null;
        })()}
        bar={
          filters.includes("location") || filters.includes("category") ? (
            <>
              {filters.includes("location") && <LocationFilter where={where} onChange={(w) => go(whereParams(w))} />}
              {filters.includes("category") && (
                <label className="grid gap-1 text-sm font-semibold">
                  Type
                  <Select className="w-auto" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="">Every type</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
            </>
          ) : undefined
        }
      >
        {shops.isPending ? (
          <Skeleton label="Loading shops" lines={5} />
        ) : shops.isError ? (
          <ErrorState message="Shops could not be loaded." onRetry={() => void shops.refetch()} />
        ) : (
          <Table
            caption={area ? `Shops in ${area.name} today` : "Shops today"}
            prefKey="shops-today"
            rows={shown}
            columns={columns}
            rowKey={(r) => r.id}
            rowLabel={(r) => r.name}
            onOpen={(r) => setOpen(r)}
            openKey={open?.id ?? null}
            empty={rows.length === 0 ? "No shops in this location." : card === "no_answer" ? "Every shop has checked in." : "No shops match."}
          />
        )}
      </FilterRail>
      {open && <ShopDayModal row={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

const clock = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** Call, text and map as icons; the number isn't printed (it's in the link). */
function ReachIcons({ row }: { row: Row }) {
  const map = mapLink(row);
  const icon = "inline-grid size-9 place-content-center rounded-lg text-ad-ink hover:bg-ad-raised";
  return (
    <span className="flex items-center gap-1">
      {row.phone ? (
        <>
          <a className={icon} href={`tel:${row.phone}`} aria-label={`Call ${row.name}`} title={`Call ${row.phone}`}>
            <Phone aria-hidden="true" className="size-4" />
          </a>
          <a className={icon} href={`sms:${row.phone}`} aria-label={`Text ${row.name}`} title={`Text ${row.phone}`}>
            <MessageSquare aria-hidden="true" className="size-4" />
          </a>
        </>
      ) : (
        <span className="text-sm text-ad-muted">No number</span>
      )}
      {map && (
        <a className={icon} href={map} target="_blank" rel="noreferrer" aria-label={`Map of ${row.name}`} title="Open in maps">
          <MapPin aria-hidden="true" className="size-4" />
        </a>
      )}
    </span>
  );
}

const TODAY_CARD: Record<string, string> = {
  usual: "bg-ad-green-soft",
  different: "bg-ad-blue-soft",
  closed: "bg-ad-raised",
};
const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

/** UI48-2: one shop's day as a sheet: status, today's answer, ways to reach them, and four weeks of check-ins. */
function ShopDayModal({ row, onClose }: { row: Row; onClose: () => void }) {
  const answer = row.answer ? ANSWERS[row.answer] : null;
  const map = mapLink(row);
  const place = [row.barangay, row.city, row.province].filter(Boolean).join(", ");
  const days = row.last_28 ?? row.last_7 ?? [];
  const contact = adButton({ variant: "secondary" });
  return (
    <Modal title={row.name} subtitle={[row.area_name, place].filter(Boolean).join(", ")} onClose={onClose}>
      <div className="grid md:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        <div className="grid content-start gap-5 p-5 md:border-r md:border-ad-line">
          <p
            className={cn(
              "inline-flex w-fit items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold",
              row.is_open ? "bg-ad-green text-ad-on-fill" : "bg-ad-raised text-ad-ink",
            )}
          >
            <span aria-hidden="true" className={cn("size-2 rounded-full", row.is_open ? "bg-ad-on-fill" : "bg-ad-muted")} />
            {row.is_open ? "Open now" : "Closed now"}
          </p>
          <section aria-labelledby="day-today" className={cn("grid gap-3 rounded-2xl p-4", row.answer ? TODAY_CARD[row.answer] : "bg-ad-amber-soft")}>
            <h3 id="day-today" className="text-sm font-semibold text-ad-muted">
              Today
            </h3>
            <p className={cn("text-2xl leading-tight font-bold", !answer && "text-ad-amber-ink")}>{answer ? answer[0] : "No answer yet"}</p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[15px]">
              <dt className="text-ad-muted">Hours</dt>
              <dd className="ad-num">{row.hours_today ?? "—"}</dd>
              <dt className="text-ad-muted">Checked in</dt>
              <dd className="ad-num">{row.checked_in_at ? clock(row.checked_in_at) : "Not yet"}</dd>
              {row.reason && (
                <>
                  <dt className="text-ad-muted">Private reason</dt>
                  <dd>{row.reason}</dd>
                </>
              )}
              {row.message && (
                <>
                  <dt className="text-ad-muted">Told customers</dt>
                  <dd>“{row.message}”</dd>
                </>
              )}
            </dl>
            {!row.answer && (
              <div className="grid gap-2 border-t border-ad-amber/30 pt-3">
                <p className="text-sm text-ad-amber-ink">
                  {row.pokes_today
                    ? `Poked ${row.pokes_today} ${row.pokes_today === 1 ? "time" : "times"} today, last at ${clock(row.last_poke_at!)}.`
                    : "Not poked today."}
                </p>
                <Can cap="dispatch">
                  <PokeButton row={row} wide />
                </Can>
              </div>
            )}
          </section>
          <section aria-labelledby="day-reach" className="grid gap-2">
            <h3 id="day-reach" className="text-sm font-semibold text-ad-muted">
              Reach them
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {row.phone ? (
                <>
                  <a className={contact} href={`tel:${row.phone}`}>
                    <Phone aria-hidden="true" className="size-4" /> Call
                  </a>
                  <a className={contact} href={`sms:${row.phone}`}>
                    <MessageSquare aria-hidden="true" className="size-4" /> Text
                  </a>
                </>
              ) : (
                <p className="col-span-2 rounded-lg bg-ad-raised px-3 py-2 text-sm text-ad-muted">No number on file</p>
              )}
              {map && (
                <a className={contact} href={map} target="_blank" rel="noreferrer">
                  <MapPin aria-hidden="true" className="size-4" /> Map
                </a>
              )}
              <MessageButton party={{ shop: row.id }} name={row.name} size="md" />
            </div>
          </section>
        </div>
        {days.length > 0 && (
          <section aria-labelledby="day-weeks" className="grid content-start gap-3 p-5 max-md:border-t max-md:border-ad-line">
            <h3 id="day-weeks" className="font-bold">
              Last 4 weeks
            </h3>
            <CheckInCalendar days={days} joinedOn={row.joined_on} today={todayIso()} />
          </section>
        )}
      </div>
    </Modal>
  );
}

/** UI15-5: remind one shop that hasn't answered; asks first, then waits out the cooldown. */
function PokeButton({ row, wide = false }: { row: Row; wide?: boolean }) {
  const poke = usePokeShop();
  const confirm = useAdminConfirm();
  const toast = useToast();
  if (row.answer) return null;
  const ago = row.last_poke_at ? minutesAgo(row.last_poke_at) : null;
  const waiting = ago !== null && ago < POKE_COOLDOWN_MIN;
  const since = ago === 0 ? "just now" : `${ago} min ago`;
  const go = async () => {
    const answer = await confirm({
      title: `Poke ${row.name} to check in?`,
      body: "They get a notification, and the check-in pops up in their app even while they're using it.",
      confirmLabel: "Poke",
    });
    if (!answer.ok) return;
    poke.mutate(row.id, {
      onSuccess: () => toast(`${row.name} was poked.`),
      onError: (error) => toast(errorMessage(error, `${row.name} could not be poked.`)),
    });
  };
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        variant={wide ? "secondary" : "quiet"}
        size="sm"
        aria-label={`Poke ${row.name} to check in${waiting ? `, poked ${since}` : ""}`}
        title={waiting ? `Poked ${since}` : "Remind them to check in"}
        disabled={waiting || poke.isPending}
        onClick={() => void go()}
      >
        <Bell aria-hidden="true" className="size-4" />
        {wide && "Poke to check in"}
      </Button>
      {waiting && <span className="text-xs text-ad-muted">Poked {since}</span>}
    </span>
  );
}

/** UI15-5: poke every shop that hasn't answered (in the current location and search). */
function PokeAll({ rows }: { rows: Row[] }) {
  const poke = usePokeShops();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const n = rows.length;
  const go = async () => {
    const answer = await confirm({
      title: `Poke ${n} ${n === 1 ? "shop" : "shops"} to check in?`,
      body: "Shops poked in the last few minutes are skipped.",
      confirmLabel: "Poke all",
    });
    if (!answer.ok) return;
    poke.mutate(
      rows.map((r) => r.id),
      {
        onSuccess: (data) => toast(`Poked ${data.poked.length}${data.skipped ? `, skipped ${data.skipped}` : ""}.`),
        onError: (error) => toast(errorMessage(error, "The shops could not be poked.")),
      },
    );
  };
  // UI26: an icon in the search row; the hover label says what it does.
  return (
    <IconButton
      label={n === 1 ? "Poke the 1 shop that hasn't answered" : `Poke all ${n} shops that haven't answered`}
      tipAlign="end"
      disabled={poke.isPending}
      onClick={() => void go()}
      className="border border-ad-amber/50 bg-ad-amber-soft text-ad-amber-ink"
    >
      <BellRing aria-hidden="true" className="size-5" />
      <span aria-hidden="true" className="ad-num absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-ad-amber px-1 text-center text-xs font-bold text-ad-ink">
        {n}
      </span>
    </IconButton>
  );
}
