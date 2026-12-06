"use client";

/** C9: rate a delivered order (shop, and the rider privately), once. */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import type { Order as MyOrder } from "@/api/orders";
import { useReviewOrder } from "@/api/reviews";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";

function Stars({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <fieldset className="grid gap-1">
      <legend className="font-bold">{label}</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            aria-label={`${star} of 5`}
            aria-pressed={value === star}
            onClick={() => onChange(star)}
            className={star <= value ? "text-2xl text-warning" : "text-2xl text-line"}
          >
            ★
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function ReviewCard({ order }: { order: MyOrder }) {
  const send = useReviewOrder(order.id);
  const [shop, setShop] = useState(0);
  const [rider, setRider] = useState(0);
  const [comment, setComment] = useState("");

  if (order.review) {
    return (
      <section aria-labelledby="review-heading" className="grid gap-1 rounded-card border border-line bg-surface p-4">
        <h2 id="review-heading" className="font-bold">
          Your review
        </h2>
        <p>{"★".repeat(order.review.shop_rating)} for the shop</p>
        {order.review.comment && <p className="text-muted">{order.review.comment}</p>}
        {order.review.shop_reply && (
          <p className="text-sm">
            <span className="font-bold">Shop reply:</span> {order.review.shop_reply}
          </p>
        )}
      </section>
    );
  }
  return (
    <form
      aria-labelledby="review-heading"
      className="grid gap-3 rounded-card border border-line bg-surface p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!shop) return;
        send.mutate({ shop_rating: shop, rider_rating: rider || null, comment: comment.trim() });
      }}
    >
      <h2 id="review-heading" className="font-bold">
        Rate this order
      </h2>
      <Stars label="The shop" value={shop} onChange={setShop} />
      {order.rider && (
        <Stars label="The rider (only our team sees this)" value={rider} onChange={setRider} />
      )}
      <Field label="Comment (optional)">
        <Textarea rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <Button type="submit" className="justify-self-start" disabled={!shop || send.isPending}>
        Send review
      </Button>
      {send.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(send.error, "Your review could not be sent.")}
        </p>
      )}
    </form>
  );
}
