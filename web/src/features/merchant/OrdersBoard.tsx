"use client";

/**
 * M4/M5 Orders board (S2-15.2, S2-17.2). Phone: tabs New, Preparing, Ready.
 * Desktop: the three columns side by side. New orders show the time left
 * to accept, Accept and Reject (with a reason); accepted ones Start
 * preparing; preparing ones Mark Ready. A sound plays when a new order
 * arrives (if the browser allows it).
 */
import { TierBadge } from "@/features/account/TierCard";
import { useEffect, useRef, useState } from "react";

import { errorMessage } from "@/api/client";
import { type ShopOrder, useOrderAction, useShopOrders, useUndoStep } from "@/api/merchant";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";
import { alertNewOrder } from "@/lib/order-alert";
import { UNDO_REASONS } from "@/lib/undo-reasons";

import { orderDiscountIdUrl } from "@/api/account";
import { DocumentViewer } from "@/components/ui/document-viewer";

import { ItemRanOut, PendingChanges, pendingChanges } from "./ItemChange";
import { OnlinePaymentPanel } from "./OnlinePaymentPanel";
import { SoundUnlock } from "./SoundUnlock";

const REJECT_REASONS = [
  "Too busy right now",
  "Senior/PWD ID not valid",
  "An item ran out",
  "Closing soon",
  "Cannot deliver to this address",
];

const COLUMNS = [
  { key: "new", title: "New", statuses: ["new"] },
  { key: "preparing", title: "Preparing", statuses: ["accepted", "preparing"] },
  { key: "ready", title: "Ready", statuses: ["ready", "failed"] },
] as const;

function useMinutesLeft(deadline: string): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((new Date(deadline).getTime() - now) / 60_000));
}

function TimeLeft({ deadline }: { deadline: string }) {
  const minutes = useMinutesLeft(deadline);
  return (
    <Badge tone={minutes <= 2 ? "danger" : "warning"}>
      {minutes} min left to accept
    </Badge>
  );
}

function RejectDialog({
  order,
  onReject,
  onClose,
}: {
  order: ShopOrder;
  onReject: (reason: string) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState(REJECT_REASONS[0]);
  const [other, setOther] = useState("");
  return (
    <Dialog title={`Reject order #${order.id}`} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onReject(choice === "other" ? other.trim() : choice);
        }}
      >
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-bold">The customer sees this reason</legend>
          {[...REJECT_REASONS, "other"].map((reason) => (
            <label key={reason} className="flex items-center gap-2">
              <input
                type="radio"
                name="reason"
                checked={choice === reason}
                onChange={() => setChoice(reason)}
                className="accent-brand"
              />
              {reason === "other" ? "Other reason" : reason}
            </label>
          ))}
        </fieldset>
        {choice === "other" && (
          <Field label="Reason">
            <Input required maxLength={500} value={other} onChange={(e) => setOther(e.target.value)} />
          </Field>
        )}
        <Button type="submit" variant="danger">
          Reject order
        </Button>
      </form>
    </Dialog>
  );
}

function CashIssueDialog({
  order,
  onSend,
  onClose,
}: {
  order: ShopOrder;
  onSend: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Dialog title={`Cash problem on order #${order.id}`} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSend(reason.trim());
        }}
      >
        <Field label="What happened">
          <Input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Button type="submit" variant="danger">
          Send to Openow
        </Button>
      </form>
    </Dialog>
  );
}

function OrderCard({ order }: { order: ShopOrder }) {
  const action = useOrderAction();
  const [rejecting, setRejecting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const status = order.status ?? "new";
  const run = (name: "accept" | "preparing" | "ready", reason?: string) =>
    action.mutate({ id: order.id, action: name, reason });
  const undo = useUndoStep();
  const confirm = useConfirm();
  // M9: a step tapped by mistake can be undone shortly after, with a reason
  // (the server refuses once a rider paid or the time is up).
  const canUndo = status === "preparing" || (status === "ready" && !order.rider_paid);

  return (
    <article className="grid gap-2 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-bold">
          {canUndo && (
            <button
              type="button"
              aria-label="Undo last step"
              title="Undo last step"
              disabled={undo.isPending}
              className="rounded-control border border-line px-2 text-lg leading-none text-muted hover:bg-canvas"
              onClick={async () => {
                const answer = await confirm({
                  title: status === "ready" ? "Back to Preparing?" : "Back to Accepted?",
                  body: "Say why you undo this step.",
                  confirmLabel: "Undo",
                  reasons: UNDO_REASONS,
                });
                if (answer.ok && answer.reason) undo.mutate({ id: order.id, reason: answer.reason });
              }}
            >
              <span aria-hidden>↶</span>
            </button>
          )}
          <span>Order #{order.id}</span>
        </h3>
        {status === "new" && <TimeLeft deadline={order.accept_deadline} />}
      </div>
      <ul className="text-sm">
        {order.items.map((item, index) => (
          <li key={index}>
            {item.quantity} × {item.name}
            {(item.options ?? []).length > 0 && (
              <span className="block text-muted">{(item.options ?? []).join(", ")}</span>
            )}
            {item.note && <span className="block text-muted">Note: {item.note}</span>}
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">
        {formatPeso(order.items_total ?? "0")} items · {order.customer_name || "Customer"},{" "}
        {order.barangay} <TierBadge tier={order.customer_tier} />
      </p>
      {order.reward_name && (
        <p className="rounded-control bg-brand-soft p-2 text-sm font-bold">
          Free Balik Suki reward: {order.reward_name}
        </p>
      )}
      {order.discount_id && (
        <div className="grid gap-1 rounded-control border border-line p-2 text-sm">
          <span>
            Senior/PWD discount: {order.discount_id.kind === "pwd" ? "PWD" : "Senior"} ID of{" "}
            {order.discount_id.name_on_id}. Check it before accepting.
          </span>
          <DocumentViewer
            documents={[{ src: orderDiscountIdUrl(order.id), label: "Senior/PWD ID" }]}
          />
        </div>
      )}
      <OnlinePaymentPanel order={order} />
      {status === "accepted" && <PendingChanges order={order} />}
      {order.unusual && status === "new" && (
        <p className="rounded-control bg-warning-soft p-2 text-sm text-warning">
          Unusual: call the customer if unsure.
        </p>
      )}
      {order.needs_shop_call && status === "new" && (
        <p className="rounded-control bg-warning-soft p-2 text-sm text-warning">
          Large order. Call the customer first:{" "}
          {order.customer_mobile && (
            <a className="font-bold underline" href={`tel:${order.customer_mobile}`}>
              {order.customer_mobile}
            </a>
          )}
        </p>
      )}
      {undo.isError && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage(undo.error, "This step can't be undone any more.")}
        </p>
      )}
      {action.isError && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage(action.error, "That did not work. Try again.")}
        </p>
      )}
      <div className="flex gap-2">
        {status === "new" && (
          <>
            <Button className="flex-1" disabled={action.isPending} onClick={() => run("accept")}>
              Accept
            </Button>
            <Button variant="secondary" disabled={action.isPending} onClick={() => setRejecting(true)}>
              Reject
            </Button>
          </>
        )}
        {status === "accepted" && (
          <>
            <Button
              className="flex-1"
              disabled={
                action.isPending ||
                pendingChanges(order).length > 0 ||
                (order.payment_method === "online" && order.payment_status !== "paid")
              }
              onClick={() => run("preparing")}
            >
              Start preparing
            </Button>
            <ItemRanOut order={order} />
          </>
        )}
        {status === "preparing" && (
          <Button className="flex-1" disabled={action.isPending} onClick={() => run("ready")}>
            Mark Ready
          </Button>
        )}
        {status === "failed" && (
          <div className="grid flex-1 gap-2">
            <p className="text-sm text-danger">
              Delivery failed. Take the items back and refund the rider what they paid
              plus the return fee.
            </p>
            <Button
              disabled={action.isPending}
              onClick={() => action.mutate({ id: order.id, action: "return-received" })}
            >
              Items received back
            </Button>
          </div>
        )}
        {status === "ready" && !order.rider_paid && (
          <p className="text-sm text-muted">Waiting for the rider.</p>
        )}
        {status === "ready" && order.rider_paid && (
          <>
            <Button
              className="flex-1"
              disabled={action.isPending}
              onClick={() => action.mutate({ id: order.id, action: "received" })}
            >
              {order.payment_method === "online" ? "Handed to the rider" : "Cash received"}
            </Button>
            <Button variant="secondary" onClick={() => setReporting(true)}>
              Cash problem
            </Button>
          </>
        )}
      </div>
      {order.cash_issue && (
        <p className="text-sm text-danger">Cash problem sent: {order.cash_issue}</p>
      )}
      {reporting && (
        <CashIssueDialog
          order={order}
          onClose={() => setReporting(false)}
          onSend={(reason) => {
            setReporting(false);
            action.mutate({ id: order.id, action: "cash-issue", reason });
          }}
        />
      )}
      {rejecting && (
        <RejectDialog
          order={order}
          onClose={() => setRejecting(false)}
          onReject={(reason) => {
            setRejecting(false);
            action.mutate({ id: order.id, action: "reject", reason });
          }}
        />
      )}
    </article>
  );
}

export function OrdersBoard() {
  const orders = useShopOrders();
  const [tab, setTab] = useState<(typeof COLUMNS)[number]["key"]>("new");
  const newCount = useRef<number | null>(null);

  const fresh = (orders.data ?? []).filter((order) => order.status === "new").length;
  useEffect(() => {
    if (newCount.current !== null && fresh > newCount.current) alertNewOrder(fresh);
    newCount.current = fresh;
  }, [fresh]);

  if (orders.isPending) return <LoadingState label="Loading orders…" />;
  if (orders.isError) {
    return <ErrorState message="Orders could not be loaded." onRetry={() => void orders.refetch()} />;
  }
  if (orders.data.length === 0) {
    // UI18-2: the page keeps its heading when there are no orders (axe).
    return (
      <section className="grid gap-4">
        <h1 className="text-2xl font-bold">Orders</h1>
        <EmptyState title="No orders yet today." />
      </section>
    );
  }

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">Orders</h1>
      <SoundUnlock />
      <div role="tablist" aria-label="Order columns" className="flex gap-2 xl:hidden">
        {COLUMNS.map((column) => (
          <button
            key={column.key}
            type="button"
            role="tab"
            aria-selected={tab === column.key}
            onClick={() => setTab(column.key)}
            className={cn(
              "flex-1 rounded-control border border-line px-3 py-2 font-bold",
              tab === column.key ? "bg-ink text-white" : "bg-surface",
            )}
          >
            {column.title}
          </button>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        {COLUMNS.map((column) => {
          const rows = orders.data.filter((order) =>
            (column.statuses as readonly string[]).includes(order.status ?? "new"),
          );
          return (
            <section
              key={column.key}
              aria-label={`${column.title} (${rows.length})`}
              className={cn("grid content-start gap-3", tab !== column.key && "hidden xl:grid")}
            >
              <h2 className="font-bold text-muted">
                {column.title} ({rows.length})
              </h2>
              {rows.map((order) => (
                <OrderCard key={order.id} order={order} />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
