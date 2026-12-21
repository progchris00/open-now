"use client";

/** C9: the average shows only after enough reviews; names are shortened. */
import { useShopReviews } from "@/api/reviews";

export function ShopRating({ shopId }: { shopId: number }) {
  const reviews = useShopReviews(shopId);
  if (!reviews.data?.average) return null;
  return (
    <span className="text-sm font-bold">
      ★ {reviews.data.average} ({reviews.data.count} reviews)
    </span>
  );
}

export function ShopReviews({ shopId }: { shopId: number }) {
  const reviews = useShopReviews(shopId);
  if (!reviews.data?.average || reviews.data.reviews.length === 0) return null;
  return (
    <section aria-labelledby="reviews-heading" className="grid gap-2">
      <h2 id="reviews-heading" className="text-xl font-bold">
        Reviews
      </h2>
      <ul className="grid gap-2">
        {reviews.data.reviews.map((review) => (
          <li key={review.id} className="rounded-card border border-line bg-surface p-3">
            <p>
              <span className="font-bold">{review.name}</span>{" "}
              <span aria-label={`${review.shop_rating} of 5`}>{"★".repeat(review.shop_rating)}</span>
            </p>
            {review.comment && <p className="text-muted">{review.comment}</p>}
            {review.shop_reply && (
              <p className="text-sm">
                <span className="font-bold">Shop:</span> {review.shop_reply}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
