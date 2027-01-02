"use client";

/**
 * C5 Track it (S3-04.2). The steps New to Delivered with the current one
 * marked, the cash to prepare, the items and the delivery details. It
 * refreshes on its own. Desktop: progress and cash on the left, details on
 * the right.
 */
import { MessageButton } from "@/components/chat/RiderChat";
import Link from "next/link";
import { useState } from "react";

import { useMe } from "@/api/auth";
import { ApiError, errorMessage } from "@/api/client";
import { useCancelOrder, useMyOrder } from "@/api/orders";
import { ReportProblem } from "@/features/support/ReportProblem";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { CashBox } from "@/features/customer/checkout/CashBox";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { ChangeBanner } from "./ChangeBanner";
import { OrderCode } from "./OrderCode";
import { DeliveredRecord, PayAtDoor } from "./PayAtDoor";
import { MessageShop } from "@/features/chat/MessageShop";

import { PayOnline } from "./PayOnline";
import { ReviewCard } from "./ReviewCard";
import { isStopped, STEPS, statusLabel } from "./status";

function CancelOrder({ orderId }: { orderId: number }) {
  const cancel = useCancelOrder(orderId);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Cancel order
      </Button>
      {open && (
        <Dialog title="Cancel this order?" onClose={() => setOpen(false)}>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              cancel.mutate(reason.trim(), { onSuccess: () => setOpen(false) });
            }}
          >
            <p className="text-muted">Cancelling is free until the shop starts preparing.</p>
            <Field label="Why are you cancelling?">
              <Input maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            {cancel.isError && (
              <p role="alert" className="text-danger">
                {errorMessage(cancel.error, "The order could not be cancelled.")}
              </p>
            )}
            <Button type="submit" variant="danger" disabled={cancel.isPending || !reason.trim()}>
              Yes, cancel it
            </Button>
          </form>
        </Dialog>
      )}
    </>
  );
}

export function OrderStatus({ orderId }: { orderId: number }) {
  const order = useMyOrder(orderId);
  const me = useMe();
  const cancel = useCancelOrder(orderId);

  if (order.isPending) return <LoadingState label="Loading your order…" />;
  if (order.isError) {
    // C4: the link in the order text opens here; signed out, sign in first.
    if (order.error instanceof ApiError && [401, 403].includes(order.error.status)) {
      return (
        <EmptyState title="Sign in with the number that placed this order.">
          <Link
            href={`/sign-in?next=${encodeURIComponent(`/orders/${orderId}`)}`}
            className={buttonVariants({ className: "mt-2" })}
          >
            Sign in to see your order
          </Link>
        </EmptyState>
      );
    }
    return order.error instanceof ApiError && order.error.status === 404 ? (
      <EmptyState title="Order not found." />
    ) : (
      <ErrorState
        message="Your order could not be loaded."
        onRetry={() => void order.refetch()}
      />
    );
  }

  const data = order.data;
  const status = data.status ?? "new";
  const reached = STEPS.findIndex(([key]) => key === status);
  const stopped = isStopped(status);
  const reason = [...data.history].reverse().find((row) => row.reason)?.reason;
  // C3: every order waits for the texted code before the shop sees it.
  const awaitingConfirm = !data.confirmed_at && status === "new";

  if (status === "delivered") {
    return (
      <div className="grid gap-4">
        <DeliveredRecord order={data} />
        <ReviewCard order={data} />
      </div>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
      <div className="grid gap-4">
        <Card className="grid gap-4">
          <div>
            <p className="text-sm text-muted">Order #{data.id}</p>
            <h1 className="text-2xl font-bold">{data.shop.name}</h1>
          </div>
          {stopped ? (
            <p role="alert" className="rounded-control bg-danger-soft p-3 text-danger">
              {statusLabel(status)}
              {reason ? `: ${reason}` : ""}
            </p>
          ) : (
            <ol aria-label="Order progress" className="grid gap-2 md:grid-cols-6">
              {STEPS.map(([key, label], index) => (
                <li
                  key={key}
                  aria-current={index === reached ? "step" : undefined}
                  className={cn(
                    "rounded-control border px-3 py-2 text-sm",
                    index < reached && "border-brand-soft bg-brand-soft text-brand-strong",
                    index === reached && "border-brand bg-brand font-bold text-white",
                    index > reached && "border-line text-muted",
                  )}
                >
                  {label}
                </li>
              ))}
            </ol>
          )}
          {status === "ready" && (
            <p className="text-muted">Finding a rider for your order…</p>
          )}
          {!stopped && <PayOnline order={data} />}
          <MessageShop shopId={data.shop.id} shopName={data.shop.name} orderId={data.id} />
          {/* UI44-3: once a rider has the order, the customer can message them. */}
          {data.rider && (status === "ready" || status === "with_rider") && (
            <MessageButton
              side="customer"
              orderId={data.id}
              name={data.rider.name || "your rider"}
              unread={data.rider_chat_unread ?? 0}
              className="justify-self-start"
            />
          )}
          {status === "accepted" && (
            <ChangeBanner orderId={data.id} shopName={data.shop.name} changes={data.changes ?? []} />
          )}
          {awaitingConfirm && (
            <>
              <p className="rounded-control bg-warning-soft p-3 text-warning">
                Waiting for you to confirm this order with the texted code. The shop sees it
                once you do.
              </p>
              <OrderCode
                order={data}
                mobile={me.data?.mobile}
                onCancel={() => cancel.mutate("Not my order (quick check).")}
              />
            </>
          )}
          {data.can_cancel && <CancelOrder orderId={data.id} />}
          {status === "failed" && <ReportProblem orderId={data.id} />}
          {data.needs_shop_call && status === "new" && (
            <p className="rounded-control bg-warning-soft p-3 text-warning">
              The shop will call you to confirm this order before accepting it.
            </p>
          )}
        </Card>

        {status === "with_rider" && <PayAtDoor order={data} />}

        <Card className="grid gap-3">
          <h2 className="font-bold">Cash to prepare</h2>
          <CashBox quote={data} />
          <p className="font-bold">
            Pay with {formatPeso(data.bill ?? "0")}, your change is{" "}
            {formatPeso(data.change ?? "0")}.
          </p>
          {data.senior_pwd && (
            <p className="text-sm text-muted">Show your Senior or PWD ID to the rider.</p>
          )}
        </Card>
      </div>

      <Card className="grid gap-3">
        <h2 className="font-bold">Items</h2>
        <ul className="grid gap-2">
          {data.items.map((item, index) => (
            <li key={index} className="flex justify-between gap-3">
              <span>
                {item.quantity} × {item.name}
                {(item.options ?? []).length > 0 && (
                  <span className="block text-sm text-muted">{(item.options ?? []).join(", ")}</span>
                )}
                {item.note && (
                  <span className="block text-sm text-muted">Note: {item.note}</span>
                )}
              </span>
              <span>{formatPeso(item.line_total)}</span>
            </li>
          ))}
        </ul>
        <h2 className="font-bold">Deliver to</h2>
        <p className="text-muted">
          {data.customer_name}
          <br />
          {data.street}, {data.barangay}
          <br />
          Landmark: {data.landmark}
        </p>
      </Card>
    </div>
  );
}
