"use client";

/**
 * UI4-4 / UI9-2 Orders and dispatch: one table, filtered on the server
 * (search, status, date, area, payment, problem) with quick views as chips
 * ("Needs a rider" with its count). Filters live in the address, so a view
 * can be shared. A row opens the order (?open=order-41) with Assign rider
 * while it has none.
 */
import { Bike, CircleCheck, CircleX, Clock, Columns3, Link2, List, ListFilter, LockKeyhole, LockKeyholeOpen, type LucideIcon, PauseCircle } from "lucide-react";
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
  useSetCustomerStatus,
  useMarkDelivered,
  useOrdersFilters,
  useOrdersTable,
  useBrowseOrders,
  useDispatchList,
  useOrderTimeline,
  useOrdersSummary,
  usePageView,
  pickTiles,
} from "@/api/admin";
import { ApiError, errorMessage } from "@/api/client";
import { orderStatus, waited, when } from "@/features/admin/ui/status";

import { useOpenParam } from "../shell/useOpen";
import { Badge, type Tone } from "../ui/badge";
import { adButton, Button, IconButton, IconLink } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input, Select } from "../ui/field";
import { Money } from "../ui/money";
import { DEFAULT_ORDER_COLUMNS } from "./columns";
import { CustomerTimeline, Receipt } from "./OrderStory";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { ExportMenu } from "./ExportMenu";
import { activeFilters, FilterBar } from "./FilterBar";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { DEFAULT_ORDER_FILTERS, ORDER_FILTER_KEYS, type OrderFilterKey } from "./filters";
import { readPick, resolveSize, savePick, useTablePrefs } from "../ui/tablePrefs";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { formatPhone } from "../ui/phone";
import { Can } from "../shell/useRole";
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
    .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)) || Number(b.cash_on_hand ?? 0) - Number(a.cash_on_hand ?? 0));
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
        busy={hold.isPending}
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
          hold.mutate({ id: rider.id, status: "paused", reason: answer.reason, hold: length }, { onSuccess: () => toast(`${riderName(rider)} is on hold`) });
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

export function AssignRider({ order, riders }: { order: DispatchRow; riders: AdminRider[] }) {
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
            assign.mutate({ order: order.id, rider: chosen.id }, { onSuccess: () => toast(`Rider assigned to order #${order.id}`) });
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
              {riderName(chosen)} has ₱{Number(chosen.cash_on_hand ?? 0).toLocaleString("en-PH")} on hand and may not have change for this ₱
              {Number(order.total).toLocaleString("en-PH")} order.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!chosen || assign.isPending}>
              {assign.isPending ? "Assigning…" : "Assign rider"}
            </Button>
            {chosen && (
              <Can cap="operations">
                <HoldRider rider={chosen} riders={riders} />
              </Can>
            )}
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
    <div className="@container grid gap-5">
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
          <IconButton label="Copy link" onClick={() => void navigator.clipboard?.writeText(`${window.location.origin}/admin/orders?open=order-${data.id}`)}>
            <Link2 aria-hidden="true" className="size-4" />
          </IconButton>
          {data.customer_id != null && (
            <Can cap="trust">
              <CustomerStatusActions id={data.customer_id} status={data.customer_status} who={data.customer_name || formatPhone(data.customer_mobile)} />
            </Can>
          )}
        </div>
        {data.customer_status === "disabled" && (
          <p className="text-sm font-semibold text-ad-red">This customer&rsquo;s account is disabled. They can&rsquo;t sign in or order.</p>
        )}
        {data.customer_status === "paused" && (
          <p className="text-sm font-semibold text-ad-amber-ink">This customer&rsquo;s account is paused. They can look around but can&rsquo;t order.</p>
        )}
      </section>
      {(data.cash_issue || dispatch || canOverride) && (
        <section aria-label="Needs attention" className="grid gap-3 rounded-xl border border-ad-amber/40 bg-ad-amber-soft/50 p-3">
          {data.cash_issue && (
            <p role="alert" className="font-semibold text-ad-red">
              Cash problem: {data.cash_issue}
            </p>
          )}
          {dispatch && (
            <Can cap="dispatch">
              <AssignRider order={dispatch} riders={riders} />
            </Can>
          )}
          {canOverride && (
            <Can cap="operations">
              <MarkDelivered id={data.id} />
            </Can>
          )}
        </section>
      )}
      <div className="grid gap-6 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <CustomerTimeline order={data} />
        <Receipt order={data} />
      </div>
      <div className="grid gap-4 border-t border-ad-line pt-4 text-sm @md:grid-cols-2">
        <section aria-label="Delivery details" className="grid content-start gap-1">
          <h3 className="font-bold">Delivery</h3>
          <p>{[data.street, data.barangay].filter(Boolean).join(", ") || "–"}</p>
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
          busy={mark.isPending}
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
/** UI25-3: "▲ 20% vs last week" (same weekday), or nothing when last week had none. */
export function weekChange(now: number | undefined, before: number | undefined): string | undefined {
  if (now === undefined || !before) return undefined;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return "Same as last week";
  return `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs last week`;
}

const VIEW_ICONS: Record<string, LucideIcon> = { "": List, needs_rider: Bike, in_progress: Clock, delivered: CircleCheck, ended: CircleX };

const VIEWS = [
  { value: "", label: "All" },
  { value: "needs_rider", label: "Needs a rider" },
  { value: "in_progress", label: "In progress" },
  { value: "delivered", label: "Delivered" },
  { value: "ended", label: "Cancelled or failed" },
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

const placed = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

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
  const tablePref = useOrdersTable();
  const dispatch = useDispatchList();
  const riders = useAdminRiders();
  const openId = orderKey(open) ?? (open === null ? initialId : null);
  const [now] = useState(() => Date.now());
  const tablePrefs = useTablePrefs();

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
    shop: params.get("shop") ?? "",
    rider: params.get("rider") ?? "",
    discount: params.get("discount") ?? "",
    total_min: params.get("total_min") ?? "",
    total_max: params.get("total_max") ?? "",
    delivered_from: params.get("delivered_from") ?? "",
    delivered_to: params.get("delivered_to") ?? "",
    page: params.get("page") ?? "",
    // UI12-2: rows per page, 10 unless chosen (kept in the address and this browser).
    page_size: params.get("page_size") ?? String(resolveSize("orders", tablePrefs, readPick("orders"))),
    ...dateRange(preset, now),
  };
  const browse = useBrowseOrders(filters);
  const filtering = activeFilters(params).length > 0;
  const filterPref = useOrdersFilters();
  const shownFilters = ((filterPref.data?.filters as string[] | undefined) ?? DEFAULT_ORDER_FILTERS).filter((k): k is OrderFilterKey =>
    (ORDER_FILTER_KEYS as readonly string[]).includes(k),
  );

  const setParams = (updates: Record<string, string>) => {
    const query = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value) query.set(key, value);
      else query.delete(key);
    }
    query.delete("tab");
    if (!("page" in updates)) query.delete("page");
    const text = query.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const setParam = (key: string, value: string) => setParams({ [key]: value });
  const clearFilters = () => {
    setQ("");
    router.replace(view ? `${pathname}?view=${view}` : pathname, { scroll: false });
  };
  // UI11-5: each admin's columns (order and names) from Settings → Orders table.
  const ALL: Record<string, Column<BrowseRow>> = {
    id: { key: "id", header: "Order", cell: (o) => `#${o.id}`, sortBy: (o) => o.id },
    placed: {
      key: "placed",
      header: "Placed",
      cell: (o) => <span className="ad-num whitespace-nowrap">{placed(o.created_at)}</span>,
      sortBy: (o) => o.created_at,
    },
    waiting: { key: "waiting", header: "Waiting", cell: (o) => <span className="ad-num font-semibold text-ad-amber-ink">{waited(o.created_at, now)}</span> },
    shop: { key: "shop", header: "Shop", cell: (o) => o.shop_name, sortBy: (o) => o.shop_name },
    location: {
      key: "location",
      header: "Location",
      cell: (o) => (
        <span>
          {o.barangay || "–"}
          <span className="block text-xs text-ad-muted">{o.area}</span>
        </span>
      ),
    },
    area: { key: "area", header: "Area", cell: (o) => o.area, sortBy: (o) => o.area },
    customer: {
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
    status: { key: "status", header: "Status", cell: (o) => (o.needs_rider ? <Badge tone="amber">Needs a rider</Badge> : <StatusBadge status={o.status} />) },
    total: {
      key: "total",
      header: "Total",
      align: "right",
      cell: (o) => (
        <span className="text-ad-muted">
          <Money value={o.total} />
        </span>
      ),
      sortBy: (o) => Number(o.total),
    },
    payment: { key: "payment", header: "Payment", cell: (o) => (o.payment_method === "online" ? "Online" : "Cash") },
    rider: { key: "rider", header: "Rider", cell: (o) => o.rider_name || <span className="text-ad-muted">–</span> },
    items: { key: "items", header: "Items", align: "right", cell: (o) => <span className="ad-num">{o.items_count}</span> },
    discount: { key: "discount", header: "Senior/PWD", cell: (o) => (o.senior_pwd ? <Badge tone="blue">Yes</Badge> : "") },
    delivered_at: {
      key: "delivered_at",
      header: "Delivered at",
      cell: (o) => (o.delivered_at ? <span className="ad-num whitespace-nowrap">{placed(o.delivered_at)}</span> : "–"),
    },
  };
  const chosen = ((tablePref.data?.columns as { key: string; label?: string }[] | undefined) ?? DEFAULT_ORDER_COLUMNS.map((key) => ({ key }))).filter(
    (c) => ALL[c.key],
  );
  // The Needs-a-rider view always shows how long each order has waited.
  const withWaiting =
    view === "needs_rider" && !chosen.some((c) => c.key === "waiting") ? [...chosen.slice(0, 2), { key: "waiting" }, ...chosen.slice(2)] : chosen;
  const columns: Column<BrowseRow>[] = withWaiting.map((c: { key: string; label?: string }) => ({ ...ALL[c.key], header: c.label || ALL[c.key].header }));
  const data = browse.data;
  const page = data?.page ?? 1;

  const dispatchRow = dispatch.data?.find((o) => o.id === openId);
  // UI42-2: the dialog says the shop and how long it has waited (or when it was placed).
  const openRow = data?.results.find((o) => o.id === openId);
  const subtitle = openRow
    ? `${openRow.shop_name}, ${openRow.needs_rider ? `waiting ${waited(openRow.created_at, now)}` : `placed ${placed(openRow.created_at)}`}`
    : undefined;
  const summary = useOrdersSummary();
  const ordersView = usePageView("orders");

  return (
    <div className="grid gap-6">
      <PageHeader title="Orders" description="Every order, its rider and its story. Give waiting orders a rider." />
      {/* UI25-3: today's figures on top, like every other list page. */}
      <StatTiles
        label="Orders at a glance"
        loading={summary.isPending}
        tiles={pickTiles(
          [
            {
              key: "today",
              label: "Orders today",
              value: summary.data?.orders_today ?? "–",
              sub: weekChange(summary.data?.orders_today, summary.data?.same_day_last_week),
            },
            {
              key: "needs_rider",
              label: "Needs a rider now",
              value: summary.data?.needs_rider ?? "–",
              tone: summary.data && summary.data.needs_rider > 0 ? "amber" : undefined,
            },
            { key: "in_progress", label: "In progress now", value: summary.data?.in_progress ?? "–" },
            { key: "delivered", label: "Delivered today", value: summary.data?.delivered_today ?? "–" },
            { key: "ended", label: "Cancelled or failed today", value: summary.data?.ended_today ?? "–" },
          ],
          ordersView?.tiles,
        )}
      />
      {/* UI24-1: like Shops: the views on the left, search and filters above the table. */}
      <FilterRail
        active={activeFilters(params).length}
        onClear={clearFilters}
        filters={
          <ShowFilter
            value={VIEWS.some((v) => v.value === view) ? view : ""}
            onChange={(next) => setParams({ view: next })}
            options={VIEWS.map((v) => ({
              value: v.value,
              label: v.label,
              icon: VIEW_ICONS[v.value],
              count: v.value && data ? data.views[v.value as keyof typeof data.views] : undefined,
            }))}
          />
        }
        // UI26: search · filters · Export · Choose filters · Choose columns, one row.
        search={
          <Input
            type="search"
            aria-label="Find an order"
            placeholder="Order #, customer name or phone, shop"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        }
        actions={
          <>
            <Can cap="export">
              <ExportMenu count={data?.count ?? 0} filters={filters} params={params} />
            </Can>
            <IconLink className="max-sm:hidden" href="/admin/settings?section=orders-page&tab=filters" label="Choose filters">
              <ListFilter aria-hidden="true" className="size-5" />
            </IconLink>
            <IconLink className="max-sm:hidden" href="/admin/settings?section=orders-page&tab=columns" label="Choose columns" tipAlign="end">
              <Columns3 aria-hidden="true" className="size-5" />
            </IconLink>
          </>
        }
        bar={<FilterBar shown={shownFilters} params={params} set={setParams} />}
      >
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
            rowVersion={(o) => `${o.status}|${o.rider_name ?? ""}|${o.needs_rider ? 1 : 0}`}
            server={{
              page,
              pageSize: Number(filters.page_size) || 10,
              count: browse.data.count,
              busy: browse.isPlaceholderData,
              onPage: (next) => setParam("page", next > 1 ? String(next) : ""),
              onPageSize: (size) => {
                savePick("orders", size);
                setParam("page_size", String(size));
              },
            }}
            empty={view === "needs_rider" && !filtering && !q ? "Every order has a rider." : "No orders match these filters."}
          />
        )}
      </FilterRail>
      {openId !== null && (
        // UI43-3: the order opens in the wide pane, docked beside the list from 1280 px.
        <Drawer wide title={`Order #${openId}`} subtitle={subtitle} onClose={() => setOpen(null)}>
          <OrderDetail id={openId} dispatch={dispatchRow} riders={riders.data ?? []} />
        </Drawer>
      )}
    </div>
  );
}

/** UI56 / UI58: pause, disable (with a reason the customer sees), unpause or restore. */
function CustomerStatusActions({ id, status, who }: { id: number; status: string; who: string }) {
  const confirm = useAdminConfirm();
  const toast = useToast();
  const setStatus = useSetCustomerStatus();
  const apply = (to: "active" | "paused" | "disabled", reason: string, done: string) =>
    setStatus.mutate(
      { id, status: to, reason },
      {
        onSuccess: () => toast(`${who}'s account is ${done}.`),
        onError: (error) => toast(errorMessage(error, "The account could not be changed.")),
      },
    );
  const back = async () => {
    const word = status === "paused" ? "Unpause" : "Restore";
    const answer = await confirm({
      title: `${word} ${who}'s account?`,
      body: "They can sign in and order again.",
      confirmLabel: `${word} account`,
      change: { before: status === "paused" ? "Paused" : "Disabled", after: "Active" },
    });
    if (answer.ok) apply("active", "", status === "paused" ? "unpaused" : "restored");
  };
  const pause = async () => {
    const answer = await confirm({
      title: `Pause ${who}'s account?`,
      body: "They stay signed in and can look around, but can't order. They see your reason.",
      confirmLabel: "Pause account",
      danger: true,
      change: { before: "Active", after: "Paused" },
      note: { label: "Reason (the customer sees this)", min: 5 },
    });
    if (answer.ok) apply("paused", answer.reason ?? "", "paused");
  };
  const disable = async () => {
    const answer = await confirm({
      title: `Disable ${who}'s account?`,
      body: "They are signed out now and can't sign in or order. They see your reason when they try.",
      confirmLabel: "Disable account",
      danger: true,
      change: { before: status === "paused" ? "Paused" : "Active", after: "Disabled" },
      note: { label: "Reason (the customer sees this)", min: 5 },
    });
    if (answer.ok) apply("disabled", answer.reason ?? "", "disabled");
  };
  return (
    <>
      {status === "active" && (
        <Button variant="secondary" size="sm" busy={setStatus.isPending} onClick={() => void pause()}>
          <PauseCircle aria-hidden="true" className="size-4" />
          Pause account
        </Button>
      )}
      {status !== "active" && (
        <Button variant="secondary" size="sm" busy={setStatus.isPending} onClick={() => void back()}>
          <LockKeyholeOpen aria-hidden="true" className="size-4" />
          {status === "paused" ? "Unpause account" : "Restore account"}
        </Button>
      )}
      {status !== "disabled" && (
        <Button variant="danger" size="sm" busy={setStatus.isPending} onClick={() => void disable()}>
          <LockKeyhole aria-hidden="true" className="size-4" />
          Disable account
        </Button>
      )}
    </>
  );
}
