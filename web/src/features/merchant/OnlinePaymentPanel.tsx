"use client";

/**
 * P1 on the order card: the shop checks its own GCash/Maya app for the
 * reference, then taps Payment received. A screenshot is never proof on its
 * own. Paid orders it cancels need a refund reference.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { paymentProofUrl, type ShopOrder, usePaymentAction } from "@/api/merchant";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input } from "@/components/ui/field";
import { formatPeso } from "@/lib/money";

const LABEL: Record<string, string> = {
  unpaid: "Not paid yet",
  awaiting_confirmation: "Check your app",
  paid: "Paid online",
  disputed: "Not received: our team is checking",
  refund_due: "Refund due",
  refunded: "Refunded",
};

export function OnlinePaymentPanel({ order }: { order: ShopOrder }) {
  const action = usePaymentAction();
  const confirm = useConfirm();
  const [refund, setRefund] = useState("");
  if (order.payment_method !== "online") return null;
  const amount = formatPeso(order.online_amount ?? "0");
  const status = order.payment_status ?? "unpaid";

  return (
    <div className="grid gap-2 rounded-control border border-line p-2 text-sm">
      <p className="flex items-center gap-2">
        Online {amount}{" "}
        <Badge tone={status === "paid" || status === "refunded" ? "good" : "warning"}>
          {LABEL[status] ?? status}
        </Badge>
      </p>
      {status === "awaiting_confirmation" && (
        <>
          <p>
            Reference <span className="font-bold">{order.payment_reference}</span> (
            {order.payment_provider}).{" "}
            {order.has_payment_proof && (
              <a className="underline" href={paymentProofUrl(order.id)} target="_blank" rel="noreferrer">
                See screenshot
              </a>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={action.isPending}
              onClick={async () => {
                const answer = await confirm({
                  title: "Payment received?",
                  body: `Only if your app shows ${amount} with reference ${order.payment_reference}. A screenshot is not proof.`,
                  confirmLabel: "Payment received",
                });
                if (answer.ok) action.mutate({ id: order.id, action: "payment-received" });
              }}
            >
              Payment received
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={action.isPending}
              onClick={async () => {
                const answer = await confirm({
                  title: "Payment not in your app?",
                  body: "The order is held and our team checks the reference with you and the customer.",
                  confirmLabel: "Not received",
                  danger: true,
                });
                if (answer.ok) action.mutate({ id: order.id, action: "payment-not-received" });
              }}
            >
              Not received
            </Button>
          </div>
        </>
      )}
      {status === "refund_due" && (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (refund.trim()) action.mutate({ id: order.id, action: "refund", reference: refund.trim() });
          }}
        >
          <Field label={`Refund ${amount}: reference`} className="flex-1">
            <Input value={refund} onChange={(e) => setRefund(e.target.value)} />
          </Field>
          <Button type="submit" size="sm" disabled={action.isPending}>
            Refund sent
          </Button>
        </form>
      )}
      {action.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(action.error, "That did not work.")}
        </p>
      )}
    </div>
  );
}
