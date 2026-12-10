"use client";

/**
 * UI4-4 Orders and dispatch. Two tabs: Needs a rider (the dispatch list,
 * orders no rider accepted first) and All orders (search by number, shop or
 * customer number). A row opens the order in the drawer (?open=order-41):
 * money, cash problem, pickup photo, one timeline, and Assign rider while
 * it has none. The tab lives in the URL too (?tab=needs-rider).
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import {
  type AdminRider,
  type DispatchRow,
  type OrderTimeline,
  pickupPhotoUrl,
  useAdminRiders,
  useAssignRider,
  useSetRiderStatus,
  useDispatchList,
  useFindOrders,
  useOrderTimeline,
} from "@/api/admin";
import { ApiError, errorMessage } from "@/api/client";
import { orderStatus, waited, when } from "@/features/admin/ui/status";

import { useOpenParam } from "../shell/useOpen";
import { Badge, type Tone } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input, Select } from "../ui/field";
import { Money } from "../ui/money";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { Tabs } from "../ui/tabs";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";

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

const DOT: Record<Step["kind"], string> = { status: "bg-ad-green", offer: "bg-ad-blue", cash: "bg-ad-amber" };

function OrderDetail({ id, dispatch, riders }: { id: number; dispatch?: DispatchRow; riders: AdminRider[] }) {
  const order = useOrderTimeline(id);
  if (order.isPending) return <Skeleton label="Loading the order" lines={6} />;
  if (order.isError) return <ErrorState message={`Order #${id} could not be loaded.`} onRetry={() => void order.refetch()} />;
  const data = order.data;
  const money: [string, string | undefined][] = [
    ["Items", data.items_total],
    ["Delivery", data.delivery_fee],
    ["Service fee", data.service_fee],
    ["Discount", data.discount && Number(data.discount) > 0 ? `-${data.discount}` : undefined],
    ["Cash given", data.bill],
    ["Change", data.change],
  ];
  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <StatusBadge status={data.status} />
        <p className="font-semibold">
          {data.shop_name} to {data.customer_name || "the customer"}, {data.barangay}
        </p>
        {data.landmark && <p className="text-sm text-ad-muted">Landmark: {data.landmark}</p>}
        <a href={`tel:${data.customer_mobile}`} className="text-ad-blue underline-offset-2 hover:underline">
          Call {data.customer_mobile}
        </a>
      </div>
      {data.cash_issue && (
        <p role="alert" className="rounded-lg bg-ad-red-soft px-3 py-2 font-semibold text-ad-red">
          Cash problem: {data.cash_issue}
        </p>
      )}
      {dispatch && <AssignRider order={dispatch} riders={riders} />}
      {data.items.length > 0 && (
        <section aria-labelledby="items" className="grid gap-2">
          <h3 id="items" className="font-bold">
            Items
          </h3>
          <ul className="grid gap-1">
            {data.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-4">
                <span>
                  <span className="ad-num">{item.quantity} ×</span> {item.name}
                  {item.options.length > 0 && <span className="text-sm text-ad-muted"> ({item.options.join(", ")})</span>}
                  {item.note && <span className="block text-sm text-ad-muted">Note: {item.note}</span>}
                </span>
                <Money value={item.line_total} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="money" className="grid gap-2">
        <h3 id="money" className="font-bold">
          Money
        </h3>
        <dl className="grid gap-1">
          {money
            .filter(([, value]) => value !== undefined && value !== null)
            .map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-ad-muted">{label}</dt>
                <dd>
                  <Money value={value} />
                </dd>
              </div>
            ))}
          <div className="flex justify-between gap-4 border-t border-ad-line pt-1 font-bold">
            <dt>Total</dt>
            <dd>
              <Money value={data.total} />
            </dd>
          </div>
        </dl>
      </section>
      {data.has_pickup_photo && (
        <a className="grid w-fit gap-1" href={pickupPhotoUrl(data.id)} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated */}
          <img src={pickupPhotoUrl(data.id)} alt={`Pickup photo of order ${data.id}`} className="h-32 rounded-lg border border-ad-line object-cover" />
          <span className="text-sm text-ad-blue underline">Open the pickup photo</span>
        </a>
      )}
      <section aria-labelledby="timeline" className="grid gap-2">
        <h3 id="timeline" className="font-bold">
          Timeline
        </h3>
        <ol className="grid gap-3">
          {stepsOf(data).map((step, index) => (
            <li key={index} className="grid grid-cols-[12px_minmax(0,1fr)] gap-3">
              <span aria-hidden="true" className={`mt-1.5 size-2.5 rounded-full ${DOT[step.kind]}`} />
              <span className="grid">
                <span className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-semibold">{step.title}</span>
                  <time dateTime={step.at} className="ad-num text-sm text-ad-muted">
                    {when(step.at)}
                  </time>
                </span>
                {step.detail && <span className="text-sm text-ad-muted">{step.detail}</span>}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

type Tab = "needs-rider" | "all";

export function OrdersDesk({ initialId = null }: { initialId?: number | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useOpenParam();
  const tab: Tab = params.get("tab") === "all" ? "all" : "needs-rider";
  const [q, setQ] = useState("");
  const dispatch = useDispatchList();
  const riders = useAdminRiders();
  const found = useFindOrders(q);
  const openId = orderKey(open) ?? (open === null ? initialId : null);
  const now = dispatch.dataUpdatedAt;

  const setTab = (next: Tab) => {
    const query = new URLSearchParams(params.toString());
    query.set("tab", next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  const dispatchColumns: Column<DispatchRow>[] = [
    { key: "id", header: "Order", cell: (o) => `#${o.id}`, sortBy: (o) => o.id },
    { key: "shop", header: "Shop", cell: (o) => o.shop_name, sortBy: (o) => o.shop_name },
    { key: "to", header: "To", cell: (o) => o.barangay || "Customer", wide: true },
    { key: "waited", header: "Waiting", cell: (o) => <span className="ad-num font-semibold text-ad-amber-ink">{waited(o.created_at, now)}</span>, sortBy: (o) => o.created_at },
    { key: "state", header: "State", cell: (o) => <StatusBadge status={o.status} noRider={o.needs_dispatch} /> },
    { key: "total", header: "Total", cell: (o) => <Money value={o.total} />, align: "right", sortBy: (o) => Number(o.total) },
  ];
  type Found = NonNullable<typeof found.data>[number];
  const foundColumns: Column<Found>[] = [
    { key: "id", header: "Order", cell: (o) => `#${o.id}`, sortBy: (o) => o.id },
    { key: "shop", header: "Shop", cell: (o) => o.shop_name, sortBy: (o) => o.shop_name },
    { key: "customer", header: "Customer", cell: (o) => o.customer_mobile, wide: true },
    { key: "state", header: "State", cell: (o) => <StatusBadge status={o.status} /> },
    { key: "total", header: "Total", cell: (o) => <Money value={o.total} />, align: "right", sortBy: (o) => Number(o.total ?? 0) },
  ];

  const dispatchRow = dispatch.data?.find((o) => o.id === openId);

  return (
    <div className="grid gap-6">
      <PageHeader title={<>Orders</>} description={<>Give waiting orders a rider, and look up any order&apos;s history.</>} />
      <Tabs
        label="Orders"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "needs-rider", label: "Needs a rider", count: dispatch.data?.length },
          { value: "all", label: "All orders" },
        ]}
      />
      {tab === "needs-rider" ? (
        dispatch.isPending ? (
          <Skeleton label="Loading orders that need a rider" lines={5} />
        ) : dispatch.isError ? (
          <ErrorState message="Orders that need a rider could not be loaded." onRetry={() => void dispatch.refetch()} />
        ) : (
          <Table
            caption="Orders that need a rider"
            rows={dispatch.data}
            columns={dispatchColumns}
            rowKey={(o) => o.id}
            rowLabel={(o) => `Order #${o.id}`}
            onOpen={(o) => setOpen(`order-${o.id}`)}
            openKey={openId}
            empty="Every order has a rider."
          />
        )
      ) : (
        <div className="grid gap-3">
          <div className="max-w-md">
            <Field label="Find an order">
              <Input type="search" placeholder="Order number, shop or customer number" value={q} onChange={(e) => setQ(e.target.value)} />
            </Field>
          </div>
          {found.isPending ? (
            <Skeleton label="Searching orders" lines={5} />
          ) : found.isError ? (
            <ErrorState message="Orders could not be loaded." onRetry={() => void found.refetch()} />
          ) : (
            <Table
              caption="Orders"
              rows={found.data}
              columns={foundColumns}
              rowKey={(o) => o.id}
              rowLabel={(o) => `Order #${o.id}`}
              onOpen={(o) => setOpen(`order-${o.id}`)}
              openKey={openId}
              empty={q ? `No orders match “${q}”.` : "No orders yet."}
            />
          )}
        </div>
      )}
      {openId !== null && (
        <Drawer title={`Order #${openId}`} onClose={() => setOpen(null)}>
          <OrderDetail id={openId} dispatch={dispatchRow} riders={riders.data ?? []} />
        </Drawer>
      )}
    </div>
  );
}
