"use client";

/**
 * Quick check (S3-02.2): an unusual order waits for the customer to say it
 * is theirs, while the shop reviews it. A timer counts down to confirm_by
 * (unusual_confirm_minutes after placing); after that the order is
 * cancelled and nothing is owed.
 *
 * Phone: full screen. Tablet and desktop: a centered dialog over the order.
 */
import { useEffect, useState } from "react";

import { errorMessage } from "@/api/client";
import { useConfirmOrder } from "@/api/orders";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatPeso } from "@/lib/money";

type QuickCheckProps = {
  order: { id: number; total: string; confirm_by: string | null };
  onCancel?: () => void;
};

function useSecondsLeft(deadline: string | null): number {
  const end = deadline ? new Date(deadline).getTime() : 0;
  const left = () => Math.max(0, Math.ceil((end - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(left()), 1000);
    return () => clearInterval(timer);
    // `left` only reads `end`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end]);
  return seconds;
}

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export function QuickCheck({ order, onCancel }: QuickCheckProps) {
  const confirm = useConfirmOrder(order.id);
  const seconds = useSecondsLeft(order.confirm_by);
  const [hidden, setHidden] = useState(false);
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
        <div className="grid gap-4">
          <p>
            This order is bigger or more frequent than usual. Please confirm it is yours
            so the shop can accept it. You will pay {formatPeso(order.total)} in cash at
            the door.
          </p>
          <p className="text-center">
            <span className="block text-sm text-muted">Time left to confirm</span>
            <span role="timer" aria-live="off" className="text-4xl font-bold tabular-nums">
              {clock(seconds)}
            </span>
          </p>
          {confirm.isError && (
            <p role="alert" className="text-danger">
              {errorMessage(confirm.error, "The order could not be confirmed.")}
            </p>
          )}
          <Button size="lg" disabled={confirm.isPending} onClick={() => confirm.mutate()}>
            Yes, it&apos;s my order
          </Button>
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              No, cancel it
            </Button>
          )}
        </div>
      )}
    </Dialog>
  );
}
