"use client";

/** C9: the shop's reviews; it may reply once to each. */
import { useState } from "react";

import { type PublicReview, useMerchantReviews, useReplyToReview } from "@/api/reviews";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Textarea } from "@/components/ui/field";

function Reply({ review }: { review: PublicReview }) {
  const reply = useReplyToReview();
  const [text, setText] = useState("");
  if (review.shop_reply) {
    return (
      <p className="text-sm">
        <span className="font-bold">Your reply:</span> {review.shop_reply}
      </p>
    );
  }
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) reply.mutate({ id: review.id, reply: text.trim() });
      }}
    >
      <Field label={`Reply to ${review.name} (once)`}>
        <Textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <Button type="submit" size="sm" variant="secondary" className="justify-self-start" disabled={reply.isPending}>
        Send reply
      </Button>
    </form>
  );
}

export function ReviewsCard() {
  const reviews = useMerchantReviews();
  return (
    <Card className="grid gap-3">
      <h2 className="text-xl font-bold">Reviews</h2>
      {reviews.data?.length === 0 && <p className="text-muted">No reviews yet.</p>}
      <ul className="grid gap-3">
        {reviews.data?.map((review) => (
          <li key={review.id} className="grid gap-1 border-t border-line pt-3">
            <p>
              <span className="font-bold">{review.name}</span>{" "}
              <span aria-label={`${review.shop_rating} of 5`}>{"★".repeat(review.shop_rating)}</span>
            </p>
            {review.comment && <p className="text-muted">{review.comment}</p>}
            <Reply review={review} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
