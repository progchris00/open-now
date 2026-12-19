"use client";

/**
 * P1: pay the shop directly with its own QR, after it accepts. Openow never
 * holds the money. The reference number is required; a screenshot helps but
 * the shop always checks its own app.
 */
import { useEffect, useState } from "react";

import { errorMessage } from "@/api/client";
import { type Order, orderQrUrl, usePayOrder } from "@/api/orders";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { formatPeso } from "@/lib/money";

export const QR_WARNING =
  "Pay only to the QR shown on this order page. Never pay to a QR sent in chat.";

function useSecondsLeft(until: string | null | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  if (!until) return null;
  return Math.max(0, Math.round((new Date(until).getTime() - now) / 1000));
}

export function PayOnline({ order }: { order: Order }) {
  const payment = order.payment;
  const pay = usePayOrder(order.id);
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const left = useSecondsLeft(payment?.pay_by);
  if (!payment || payment.method !== "online") return null;

  const amount = formatPeso(payment.online_amount);
  const door = Number(payment.door_amount) > 0 ? formatPeso(payment.door_amount) : null;
  let body: React.ReactNode;
  if (payment.status === "unpaid" && order.status === "new") {
    body = <p>You pay {amount} online after the shop accepts your order.</p>;
  } else if (payment.status === "unpaid" && order.status === "accepted") {
    body = (
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (reference.trim()) pay.mutate({ reference: reference.trim(), proof });
        }}
      >
        <p className="text-lg">
          Pay <span className="font-bold">{amount}</span> to {payment.qr_account_name} (
          {payment.qr_provider}).
        </p>
        {left !== null && (
          <p role="timer" className="font-bold text-warning">
            Pay within {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </p>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={orderQrUrl(order.id)}
          alt={`Payment QR of ${payment.qr_account_name}`}
          className="size-64 justify-self-center rounded-control border border-line bg-surface"
        />
        <p className="text-sm font-bold">{QR_WARNING}</p>
        <Field label="Reference number">
          <Input required value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label="Screenshot (optional)">
          <Input type="file" accept="image/*" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
        </Field>
        <Button type="submit" className="justify-self-start" disabled={!reference.trim() || pay.isPending}>
          I paid
        </Button>
        {pay.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(pay.error, "Your payment could not be sent.")}
          </p>
        )}
      </form>
    );
  } else if (payment.status === "awaiting_confirmation") {
    body = <p>Waiting for the shop to check its app for reference {payment.reference}.</p>;
  } else if (payment.status === "paid") {
    body = (
      <p>
        Paid {amount} online.{door ? ` Pay the rider ${door} in cash for the delivery fee.` : ""}
      </p>
    );
  } else if (payment.status === "disputed") {
    body = <p>The shop couldn&apos;t find your payment. Our team is checking it.</p>;
  } else if (payment.status === "refund_due") {
    body = <p>The shop will refund {amount} to your account.</p>;
  } else if (payment.status === "refunded") {
    body = <p>Refunded. Reference {payment.refund_reference}.</p>;
  } else {
    body = <p>Online payment: {amount}.</p>;
  }
  return (
    <section aria-labelledby="online-pay-heading" className="grid gap-2 rounded-card border border-line bg-surface p-4">
      <h2 id="online-pay-heading" className="font-bold">
        Online payment
      </h2>
      {body}
    </section>
  );
}
