"use client";

/**
 * UI4-4 / UI9-2 Orders and dispatch: one table, filtered on the server
 * (search, status, date, area, payment, problem) with quick views as chips
 * ("Needs a rider" with its count). Filters live in the address, so a view
 * can be shared. A row opens the order (?open=order-41) with Assign rider
 * while it has none.
 */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import {
  type AdminRider,
  type BrowseRow,
  type DispatchRow,
  type OrderTimeline,
  useAdminRiders,
  useAssignRider,
  useSetRiderStatus,
  useAdminAreas,
  useMarkDelivered,
  useBrowseOrders,
  useDispatchList,
  useOrderTimeline,
} from "@/api/admin";
import { ApiError, errorMessage } from "@/api/client";
import { orderStatus, waited, when } from "@/features/admin/ui/status";

import { useOpenParam } from "../shell/useOpen";
import { Badge, type Tone } from "../ui/badge";
import { adButton, Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Modal } from "../ui/modal";
import { Field, Input, Select } from "../ui/field";
import { Money } from "../ui/money";
import { CustomerTimeline, Receipt } from "./OrderStory";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { formatPhone } from "../ui/phone";
import { cn } from "@/lib/cn";

const TONE: Record<string, Tone> = { good: "green", warning: "amber", danger: "red", info: "blue", neutral: "neutral" };

function StatusBadge({ status, noRider }: { status?: string; noRider?: boolean }) {
  if (noRider) return <Badge tone="amber">No rider accepted</Badge>;
  const { label, tone } = orderStatus(status);
  return <Badge tone={TONE[tone]}>{label}</Badge>;
}

/** Riders who can take the order: approved, same area, online first, then most cash. */
export function ridersFor(order: Pick<DispatchRow, "area">, riders: AdminRider[]): AdminRider[] {
  return riders
    .filter((r) => r.status === "approved" && r.area === order.area)
    .sort(
      (a, b) =>
        Number(Boolean(b.online)) - Number(Boolean(a.online)) || Number(b.cash_on_hand ?? 0) - Number(a.cash_on_hand ?? 0),
    );
}

/** UI5-1: at or under this, a rider may not have change for a big bill. */
export const LOW_CASH = 500;

export const HOLD_REASONS = ["Not enough cash for change", "Asked to stop for today", "Customer complaint", "Other"];

/** Other approved riders online in the same area: who is left after a hold. */
export function ridersLeft(rider: Pick<AdminRider, "id" | "area">, riders: AdminRider[]): number {
  return riders.filter((r) => r.id !== rider.id && r.area === rider.area && r.status === "approved" && r.online).length;
}

export function orderKey(open: string | null): number | null {
  const match = open?.match(/^order-(\d+)$/);
  return match ? Number(match[1]) : null;
}

function riderName(rider: AdminRider): string {
  return rider.name || rider.mobile;
}

/** UI10-4: how long a hold lasts (2 hours unless chosen). */
export const HOLD_LENGTHS = [
  { value: "30m", label: "30 minutes", words: "for 30 minutes" },
  { value: "1h", label: "1 hour", words: "for 1 hour" },
  { value: "2h", label: "2 hours", words: "for 2 hours" },
  { value: "eod", label: "End of today", words: "until the end of today" },
  { value: "none", label: "Until I restore", words: "until you restore them" },
] as const;

function HoldRider({ rider, riders }: { rider: AdminRider; riders: AdminRider[] }) {
  const hold = useSetRiderStatus();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const left = ridersLeft(rider, riders);
  const [length, setLength] = useState<(typeof HOLD_LENGTHS)[number]["value"]>("2h");
  const words = HOLD_LENGTHS.find((h) => h.value === length)!.words;
  return (
    <>
      <Field label="Hold for">
        <Select value={length} onChange={(e) => setLength(e.target.value as typeof length)}>
          {HOLD_LENGTHS.map((h) => (
            <option key={h.value} value={h.value}>
              {h.label}
            </option>
          ))}
        </Select>
      </Field>
      <Button
        variant="secondary"
        disabled={hold.isPending}
        onClick={async () => {
          const answer = await confirm({
            title: `Hold ${riderName(rider)}?`,
            body: `They go offline and get no offers ${words}. ${
              left === 0 ? "No other rider is online in this area." : `${left} other ${left === 1 ? "rider is" : "riders are"} online in this area.`
            }`,
            confirmLabel: "Hold rider",
            danger: left === 0,
            change: { before: rider.online ? "Online" : "Offline", after: "On hold" },
            reasons: HOLD_REASONS,
          });
          if (!answer.ok || !answer.reason) return;
          hold.mutate(
            { id: rider.id, status: "paused", reason: answer.reason, hold: length },
            { onSuccess: () => toast(`${riderName(rider)} is on hold`) },
          );
        }}
      >
        Hold rider
      </Button>
      {hold.isError && (
        <p role="alert" className="text-ad-red">
          {errorMessage(hold.error, "The rider could not be put on hold.")}
        </p>
      )}
    </>
  );
}

function AssignRider({ order, riders }: { order: DispatchRow; riders: AdminRider[] }) {
  const assign = useAssignRider();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const [rider, setRider] = useState("");
  const options = ridersFor(order, riders);
  const chosen = options.find((r) => String(r.id) === rider);
  const conflict = assign.error instanceof ApiError && assign.error.status === 409;

  return (
    <section aria-labelledby="assign" className="grid gap-3 rounded-xl bg-ad-amber-soft p-4">
      <h3 id="assign" className="font-bold text-ad-amber-ink">
        Needs a rider{order.needs_dispatch ? ": no rider accepted the offers" : ""}
      </h3>
      {options.length === 0 ? (
        <p className="text-ad-ink">No approved rider in this area yet.</p>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!chosen || assign.isPending) return;
            const answer = await confirm({
              title: `Assign ${riderName(chosen)} to order #${order.id}?`,
              confirmLabel: "Assign rider",
              change: { before: "No rider", after: riderName(chosen) },
              body: chosen.online ? undefined : `${riderName(chosen)} is offline right now.`,
            });
            if (!answer.ok) return;
            assign.mutate(
              { order: order.id, rider: chosen.id },
              { onSuccess: () => toast(`Rider assigned to order #${order.id}`) },
            );
          }}
        >
          <Field label="Rider" hint="Online riders first, then by cash on hand.">
            <Select value={rider} onChange={(event) => setRider(event.target.value)}>
              <option value="">Choose a rider</option>
              {options.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  {riderName(r)}, {r.online ? "online" : "offline"}, ₱{Number(r.cash_on_hand ?? 0).toLocaleString("en-PH")} on hand
                  {Number(r.cash_on_hand ?? 0) <= LOW_CASH ? " (low cash)" : ""}
                </option>
              ))}
            </Select>
          </Field>
          {chosen && Number(chosen.cash_on_hand ?? 0) <= LOW_CASH && (
            <p className="rounded-lg bg-ad-surface p-2 text-sm text-ad-amber-ink">
              {riderName(chosen)} has ₱{Number(chosen.cash_on_hand ?? 0).toLocaleString("en-PH")} on hand and may not have change
              for this ₱{Number(order.total).toLocaleString("en-PH")} order.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!chosen || assign.isPending}>
              {assign.isPending ? "Assigning…" : "Assign rider"}
            </Button>
            {chosen && <HoldRider rider={chosen} riders={riders} />}
          </div>
        </form>
      )}
      {assign.isError && (
        <p role="alert" className="text-ad-red">
          {conflict
            ? `${errorMessage(assign.error, "Someone else changed this order.")} The list is refreshed.`
            : "The rider could not be assigned. Try again."}
        </p>
      )}
    </section>
  );
}

type Step = { at: string; title: string; detail?: string; kind: "status" | "offer" | "cash" };

export function stepsOf(order: OrderTimeline): Step[] {
  return [
    ...order.history.map((row) => ({ kind: "status" as const, at: row.changed_at, title: orderStatus(row.status).label, detail: row.reason || undefined })),
    ...order.offers.map((offer) => ({
      kind: "offer" as const,
      at: offer.sent_at,
      title: `Offer to rider ${offer.rider}: ${offer.result}`,
      detail: offer.answered_at ? `Answered ${when(offer.answered_at)}` : "No answer",
    })),
    ...order.cash.map((line) => ({
      kind: "cash" as const,
      at: line.created_at,
      title: `₱${Number(line.amount).toLocaleString("en-PH", { minimumFractionDigits: 2 })} ${line.type.replace(/_/g, " ")}`,
      detail: `${line.from_party} to ${line.to_party}${line.reason ? `, ${line.reason}` : ""}`,
    })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}


function OrderDetail({ id, dispatch, riders }: { id: number; dispatch?: DispatchRow; riders: AdminRider[] }) {
  const order = useOrderTimeline(id);
  if (order.isPending) return <Skeleton label="Loading the order" lines={6} />;
  if (order.isError) return <ErrorState message={`Order #${id} could not be loaded.`} onRetry={() => void order.refetch()} />;
  const data = order.data;
  const first = data.history[0];
  const doneAt = data.history.find((r) => r.status === "delivered");
  const total = first && doneAt ? Math.round((new Date(doneAt.changed_at).getTime() - new Date(first.changed_at).getTime()) / 60_000) : null;
  const canOverride = data.status === "with_rider" && !data.has_delivery_photo;
  return (
    <div className="grid gap-5">
      {/* UI11-4: one summary line, quick actions, then only what needs doing. */}
      <section aria-label="Summary" className="grid gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusBadge status={data.status} />
          <span className="font-semibold">
            {data.shop_name} → {data.customer_name || "the customer"}
          </span>
          <span className="ad-num text-sm text-ad-muted">
            {formatPhone(data.customer_mobile)} · {data.barangay || "–"}, {data.area_name}
          </span>
          {total !== null && <span className="ml-auto text-sm font-semibold text-ad-green">{total} min order to door</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`tel:${data.customer_mobile}`} className={adButton({ variant: "secondary", size: "sm" })}>
            Call {data.customer_mobile}
          </a>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void navigator.clipboard?.writeText(`${window.location.origin}/admin/orders?open=order-${data.id}`)}
          >
            Copy link
          </Button>
        </div>
      </section>
      {(data.cash_issue || dispatch || canOverride) && (
        <section aria-label="Needs attention" className="grid gap-3 rounded-xl border border-ad-amber/40 bg-ad-amber-soft/50 p-3">
          {data.cash_issue && (
            <p role="alert" className="font-semibold text-ad-red">
              Cash problem: {data.cash_issue}
            </p>
          )}
          {dispatch && <AssignRider order={dispatch} riders={riders} />}
          {canOverride && <MarkDelivered id={data.id} />}
        </section>
      )}
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <CustomerTimeline order={data} />
        <Receipt order={data} />
      </div>
      <div className="grid gap-4 border-t border-ad-line pt-4 text-sm sm:grid-cols-2">
        <section aria-label="Delivery details" className="grid content-start gap-1">
          <h3 className="font-bold">Delivery</h3>
          <p>
            {[data.street, data.barangay].filter(Boolean).join(", ") || "–"}
          </p>
          {data.landmark && <p className="text-ad-muted">Landmark: {data.landmark}</p>}
          {data.delivery_note && <p className="text-ad-muted">Note: {data.delivery_note}</p>}
        </section>
        <section aria-label="Payment details" className="grid content-start gap-1">
          <h3 className="font-bold">Payment</h3>
          <p>{data.payment_method === "online" ? "Online payment" : "Cash on delivery"}</p>
          {data.payment_method === "online" && (
            <p className="text-ad-muted">
              {data.payment_status}
              {data.payment_reference ? ` · Ref ${data.payment_reference}` : ""}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

/** UI11-3/4: an admin marks a with-rider order delivered without the photo, with a reason. */
function MarkDelivered({ id }: { id: number }) {
  const mark = useMarkDelivered();
  const confirm = useAdminConfirm();
  const toast = useToast();
  return (
    <div className="grid gap-1">
      <p className="text-sm">No delivery photo yet. If the rider can&apos;t take one, you can mark it delivered.</p>
      <div>
        <Button
          variant="secondary"
          size="sm"
          disabled={mark.isPending}
          onClick={async () => {
            const answer = await confirm({
              title: "Mark delivered without a photo?",
              body: "Only once the customer has the order and the cash is recorded.",
              confirmLabel: "Mark delivered",
              reasons: ["Rider's camera does not work", "No signal at the door", "Customer confirmed by phone"],
            });
            if (answer.ok && answer.reason) mark.mutate({ id, reason: answer.reason }, { onSuccess: () => toast("Marked delivered") });
          }}
        >
          Mark delivered
        </Button>
      </div>
      {mark.isError && (
        <p role="alert" className="text-sm text-ad-red">
          {errorMessage(mark.error, "It could not be marked delivered.")}
        </p>
      )}
    </div>
  );
}

/** UI9-2: quick views over the one orders table ("Needs a rider" is a chip). */
const VIEWS = [
  { value: "", label: "All" },
  { value: "needs_rider", label: "Needs a rider" },
  { value: "in_progress", label: "In progress" },
  { value: "delivered", label: "Delivered" },
  { value: "ended", label: "Cancelled or failed" },
] as const;

const STATUS_OPTIONS = [
  ["new", "New"],
  ["accepted", "Accepted"],
  ["preparing", "Preparing"],
  ["ready", "Ready"],
  ["with_rider", "With rider"],
  ["delivered", "Delivered"],
  ["cancelled", "Cancelled"],
  ["rejected", "Rejected"],
  ["failed", "Failed delivery"],
] as const;

const DATES = [
  ["", "Any time"],
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7d", "Last 7 days"],
  ["month", "This month"],
] as const;

const manilaDay = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(t);

/** A date preset as Manila from/to days. */
export function dateRange(preset: string, now = Date.now()): { from?: string; to?: string } {
  const day = 86_400_000;
  if (preset === "today") return { from: manilaDay(now), to: manilaDay(now) };
  if (preset === "yesterday") return { from: manilaDay(now - day), to: manilaDay(now - day) };
  if (preset === "7d") return { from: manilaDay(now - 6 * day), to: manilaDay(now) };
  if (preset === "month") return { from: `${manilaDay(now).slice(0, 7)}-01`, to: manilaDay(now) };
  return {};
}

const COLUMN_KEY = "openow.admin.order-columns";
const OPTIONAL = ["placed", "location", "total"] as const;
type Optional = (typeof OPTIONAL)[number];
const OPTIONAL_LABEL: Record<Optional, string> = { placed: "Placed", location: "Location", total: "Total" };

function savedHidden(): Optional[] {
  try {
    const raw = JSON.parse(localStorage.getItem(COLUMN_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((k): k is Optional => (OPTIONAL as readonly string[]).includes(k)) : [];
  } catch {
    return [];
  }
}

const placed = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );

function useDebounced(value: string, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export function OrdersDesk({ initialId = null }: { initialId?: number | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useOpenParam();
  const [q, setQ] = useState("");
  const [hidden, setHiddenState] = useState<Optional[]>(savedHidden);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const dispatch = useDispatchList();
  const riders = useAdminRiders();
  const areas = useAdminAreas();
  const openId = orderKey(open) ?? (open === null ? initialId : null);
  const [now] = useState(() => Date.now());

  // The old left-nav link (?tab=needs-rider) lands on the Needs-a-rider view.
  const view = params.get("view") ?? (params.get("tab") === "needs-rider" ? "needs_rider" : "");
  const preset = params.get("date") ?? "";
  const filters = {
    q: useDebounced(q.trim()),
    view,
    status: params.get("status") ?? "",
    area: params.get("area") ?? "",
    payment: params.get("payment") ?? "",
    problem: params.get("problem") ?? "",
    page: params.get("page") ?? "",
    ...dateRange(preset, now),
  };
  const browse = useBrowseOrders(filters);
  const filtering = Boolean(filters.status || filters.area || filters.payment || filters.problem || preset);

  const setParam = (key: string, value: string) => {
    const query = new URLSearchParams(params.toString());
    if (value) query.set(key, value);
    else query.delete(key);
    query.delete("tab");
    if (key !== "page") query.delete("page");
    const text = query.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const clearFilters = () => {
    setQ("");
    router.replace(view ? `${pathname}?view=${view}` : pathname, { scroll: false });
  };
  const setHidden = (next: Optional[]) => {
    setHiddenState(next);
    try {
      localStorage.setItem(COLUMN_KEY, JSON.stringify(next));
    } catch {
      // Private mode: kept for this tab only.
    }
  };

  const columns: Column<BrowseRow>[] = [
    { key: "id", header: "Order", cell: (o) => `#${o.id}`, sortBy: (o) => o.id },
    ...(hidden.includes("placed")
      ? []
      : [{ key: "placed", header: "Placed", cell: (o: BrowseRow) => <span className="ad-num whitespace-nowrap">{placed(o.created_at)}</span>, sortBy: (o: BrowseRow) => o.created_at }]),
    ...(view === "needs_rider"
      ? [{ key: "waited", header: "Waiting", cell: (o: BrowseRow) => <span className="ad-num font-semibold text-ad-amber-ink">{waited(o.created_at, now)}</span> }]
      : []),
    { key: "shop", header: "Shop", cell: (o) => o.shop_name, sortBy: (o) => o.shop_name },
    ...(hidden.includes("location")
      ? []
      : [{ key: "location", header: "Location", cell: (o: BrowseRow) => <span>{o.barangay || "–"}<span className="block text-xs text-ad-muted">{o.area}</span></span> }]),
    {
      key: "customer",
      header: "Customer",
      wide: true,
      cell: (o) => (
        <span className="grid">
          <span className={cn(!o.customer_name && "text-ad-muted")}>{o.customer_name || "No name"}</span>
          <span className="ad-num text-xs text-ad-muted">{formatPhone(o.customer_mobile)}</span>
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (o) => (o.needs_rider ? <Badge tone="amber">Needs a rider</Badge> : <StatusBadge status={o.status} />),
    },
    ...(hidden.includes("total")
      ? []
      : [{ key: "total", header: "Total", cell: (o: BrowseRow) => <span className="text-ad-muted"><Money value={o.total} /></span>, align: "right" as const, sortBy: (o: BrowseRow) => Number(o.total) }]),
  ];
  const data = browse.data;
  const page = data?.page ?? 1;
  const pages = data ? Math.max(1, Math.ceil(data.count / data.page_size)) : 1;

  const dispatchRow = dispatch.data?.find((o) => o.id === openId);

  return (
    <div className="grid gap-6">
      <PageHeader title="Orders" description="Every order, its rider and its story. Give waiting orders a rider." />
      <nav aria-label="Order views" className="flex flex-wrap gap-2">
        {VIEWS.map((v) => {
          const count = v.value && data ? data.views[v.value as keyof typeof data.views] : undefined;
          const current = view === v.value;
          return (
            <Link
              key={v.label}
              href={v.value ? `${pathname}?view=${v.value}` : pathname}
              aria-current={current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold",
                current ? "border-ad-green bg-ad-green-soft text-ad-green" : "border-ad-line text-ad-muted hover:text-ad-ink",
              )}
            >
              {v.label}
              {count !== undefined && count > 0 && " "}
              {count !== undefined && count > 0 && (
                <span className={cn("ad-num rounded-full px-1.5 text-xs", v.value === "needs_rider" ? "bg-ad-amber-soft text-ad-amber-ink" : "bg-ad-raised")}>
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 basis-64">
          <Field label="Find an order">
            <Input type="search" placeholder="Order #, customer name or phone, shop" value={q} onChange={(e) => setQ(e.target.value)} />
          </Field>
        </div>
        <Field label="Status">
          <Select value={filters.status} onChange={(e) => setParam("status", e.target.value)}>
            <option value="">Any status</option>
            {STATUS_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date">
          <Select value={preset} onChange={(e) => setParam("date", e.target.value)}>
            {DATES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Area">
          <Select value={filters.area} onChange={(e) => setParam("area", e.target.value)}>
            <option value="">Every area</option>
            {(areas.data ?? []).map((a) => (
              <option key={a.id} value={String(a.id)}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Payment">
          <Select value={filters.payment} onChange={(e) => setParam("payment", e.target.value)}>
            <option value="">Any payment</option>
            <option value="cod">Cash on delivery</option>
            <option value="online">Online</option>
          </Select>
        </Field>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.problem === "1"}
            onChange={(e) => setParam("problem", e.target.checked ? "1" : "")}
            className="size-4 accent-[var(--ad-green)]"
          />
          Has a problem
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-ad-muted">
          {data ? `${data.count.toLocaleString("en-PH")} ${data.count === 1 ? "order" : "orders"}` : " "}
          {(filtering || q) && (
            <>
              {" · "}
              <button type="button" onClick={clearFilters} className="font-semibold text-ad-green hover:underline">
                Clear filters
              </button>
            </>
          )}
        </span>
        <div className="relative">
          <Button variant="secondary" size="sm" aria-expanded={columnsOpen} onClick={() => setColumnsOpen((v) => !v)}>
            Columns
          </Button>
          {columnsOpen && (
            <fieldset aria-label="Show columns" className="absolute right-0 z-20 mt-1 grid w-44 gap-1 rounded-lg border border-ad-line bg-ad-surface p-2 shadow-lg">
              {OPTIONAL.map((key) => (
                <label key={key} className="flex items-center gap-2 rounded px-1 py-1 hover:bg-ad-raised">
                  <input
                    type="checkbox"
                    checked={!hidden.includes(key)}
                    onChange={() => setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key])}
                    className="size-4 accent-[var(--ad-green)]"
                  />
                  {OPTIONAL_LABEL[key]}
                </label>
              ))}
            </fieldset>
          )}
        </div>
      </div>
      {browse.isPending ? (
        <Skeleton label="Loading orders" lines={6} />
      ) : browse.isError ? (
        <ErrorState message="Orders could not be loaded." onRetry={() => void browse.refetch()} />
      ) : (
        <Table
          caption="Orders"
          rows={browse.data.results}
          columns={columns}
          rowKey={(o) => o.id}
          rowLabel={(o) => `Order #${o.id}`}
          onOpen={(o) => setOpen(`order-${o.id}`)}
          openKey={openId}
          pageSize={50}
          empty={view === "needs_rider" && !filtering && !q ? "Every order has a rider." : "No orders match these filters."}
        />
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-end gap-2 text-sm">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))}>
            Previous
          </Button>
          <span className="ad-num text-ad-muted">
            Page {page} of {pages}
          </span>
          <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setParam("page", String(page + 1))}>
            Next
          </Button>
        </nav>
      )}
      {openId !== null && (
        <Modal title={`Order #${openId}`} onClose={() => setOpen(null)}>
          <OrderDetail id={openId} dispatch={dispatchRow} riders={riders.data ?? []} />
        </Modal>
      )}
    </div>
  );
}
