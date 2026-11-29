"use client";

/**
 * Customer approve banner (S3-03.3): the shop ran out of an item and maybe
 * offers a replacement. The customer approves, removes the item, or
 * cancels the whole order for free; the shop prepares after the answer.
 */
import { errorMessage } from "@/api/client";
import { useAnswerChange } from "@/api/orders";
import { Button } from "@/components/ui/button";
import { formatPeso } from "@/lib/money";

type Change = {
  id: number;
  item_name: string;
  replacement_name?: string | null;
  replacement_price?: string | null;
  note?: string;
  status: string;
};

type ChangeBannerProps = { orderId: number; shopName: string; changes: Change[] };

export function ChangeBanner({ orderId, shopName, changes }: ChangeBannerProps) {
  const answer = useAnswerChange(orderId);
  const pending = changes.filter((change) => change.status === "pending");
  if (pending.length === 0) return null;

  return (
    <section
      aria-labelledby="change-heading"
      className="grid gap-3 rounded-card border border-warning bg-warning-soft p-4"
    >
      <h2 id="change-heading" className="font-bold text-warning">
        The shop needs your answer
      </h2>
      {pending.map((change) => (
        <div key={change.id} className="grid gap-2">
          <p>
            {shopName} is out of {change.item_name}.
            {change.replacement_name &&
              ` They offer ${change.replacement_name} (${formatPeso(change.replacement_price ?? "0")} each) instead.`}
          </p>
          {change.note && <p className="text-sm text-muted">“{change.note}”</p>}
          <div className="flex flex-wrap gap-2">
            {change.replacement_name ? (
              <Button
                disabled={answer.isPending}
                onClick={() => answer.mutate({ changeId: change.id, answer: "approve" })}
              >
                Yes, use {change.replacement_name}
              </Button>
            ) : (
              <Button
                disabled={answer.isPending}
                onClick={() => answer.mutate({ changeId: change.id, answer: "approve" })}
              >
                OK, remove it
              </Button>
            )}
            {change.replacement_name && (
              <Button
                variant="secondary"
                disabled={answer.isPending}
                onClick={() => answer.mutate({ changeId: change.id, answer: "decline" })}
              >
                No, remove it
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ changeId: change.id, answer: "cancel" })}
            >
              Cancel the order
            </Button>
          </div>
        </div>
      ))}
      <p className="text-sm text-muted">Your total updates after you answer. Cancelling is free.</p>
      {answer.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(answer.error, "Your answer was not sent.")}
        </p>
      )}
    </section>
  );
}
