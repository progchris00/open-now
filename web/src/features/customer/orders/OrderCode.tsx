"use client";

/**
 * C3 Is this your order? Every order waits for the 6-digit code texted to the
 * customer; the shop sees it only after "Yes, it's my order". A timer counts
 * down to confirm_by (order_code_minutes after placing); after that the
 * order is cancelled and nothing is owed. Resend code unlocks at
 * resend_after.
 *
 * Phone: full screen. Tablet and desktop: a centered dialog over the order.
 */
import { useEffect, useState } from "react";

import { ApiError, errorMessage } from "@/api/client";
import { useConfirmOrder, useResendOrderCode } from "@/api/orders";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { formatPeso } from "@/lib/money";

type OrderCodeProps = {
  order: { id: number; total?: string; confirm_by?: string | null; resend_after?: string | null };
  mobile?: string;
  onCancel?: () => void;
};

function secondsUntil(deadline: string | null | undefined): number {
  if (!deadline) return 0;
  return Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000));
}

/** Seconds left to each deadline, ticking every second. */
function useCountdown(...deadlines: (string | null | undefined)[]): number[] {
  const key = deadlines.join("|");
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [key]);
  return deadlines.map(secondsUntil);
}

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function refusal(error: unknown): string {
  const message = errorMessage(error, "The order could not be confirmed.");
  if (error instanceof ApiError && error.body && typeof error.body === "object") {
    const left = (error.body as { tries_left?: number }).tries_left;
    if (typeof left === "number") return `${message} ${left} ${left === 1 ? "try" : "tries"} left.`;
  }
  return message;
}

export function OrderCode({ order, mobile, onCancel }: OrderCodeProps) {
  const confirm = useConfirmOrder(order.id);
  const resend = useResendOrderCode(order.id);
  const [resendAfter, setResendAfter] = useState(order.resend_after);
  const [code, setCode] = useState("");
  const [hidden, setHidden] = useState(false);
  const [seconds, resendIn] = useCountdown(order.confirm_by, resendAfter ?? order.resend_after);
  if (hidden) return null;

  return (
    <Dialog
      title="Is this your order?"
      onClose={() => setHidden(true)}
      className="h-dvh max-h-none rounded-none md:h-auto md:max-h-[90vh] md:rounded-card"
    >
      {seconds === 0 ? (
        <p className="text-muted">
          The time to confirm has passed, so this order will be cancelled. Nothing is owed.
        </p>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            confirm.mutate(code.trim());
          }}
        >
          <p>
            We sent a 6-digit code to {mobile ?? "your number"}. Type it to send the order to the
            shop.
            {order.total && ` You will pay ${formatPeso(order.total)} in cash at the door.`}
          </p>
          <p className="text-center">
            <span className="block text-sm text-muted">Time left to confirm</span>
            <span role="timer" aria-live="off" className="text-4xl font-bold tabular-nums">
              {clock(seconds)}
            </span>
          </p>
          <Field label="6-digit code">
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              className="text-center text-2xl tracking-[0.5em]"
            />
          </Field>
          {confirm.isError && (
            <p role="alert" className="text-danger">
              {refusal(confirm.error)}
            </p>
          )}
          <Button type="submit" size="lg" disabled={confirm.isPending || code.length !== 6}>
            Yes, it&apos;s my order
          </Button>
          <Button
            variant="ghost"
            disabled={resendIn > 0 || resend.isPending}
            onClick={() =>
              resend.mutate(undefined, {
                onSuccess: (sent) => {
                  setResendAfter(sent.resend_after);
                  confirm.reset();
                  setCode("");
                },
              })
            }
          >
            {resendIn > 0 ? `Resend code in ${clock(resendIn)}` : "Resend code"}
          </Button>
          {resend.isError && (
            <p role="alert" className="text-danger">
              {errorMessage(resend.error, "A new code could not be sent.")}
            </p>
          )}
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              No, cancel it
            </Button>
          )}
        </form>
      )}
    </Dialog>
  );
}
