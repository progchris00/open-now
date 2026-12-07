"use client";

/**
 * UI2 Reviews: every review with the shop and the customer's short name.
 * An admin hides abuse, spam or personal details with a reason (audited);
 * hidden reviews stay listed under their own tab with the reason.
 * UI3-8: one page header with the Shown/Hidden tabs; stars in the brand
 * colour (the spoken "4 of 5" stays); the hidden reason as a badge.
 */
import { useState } from "react";

import { type AdminReview, useAdminReviews, useHideReview } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { type Column, DataTable } from "@/components/ui/data-table";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { PageHeader } from "./ui/PageHeader";

const REASONS = ["Abuse or insults", "Spam", "Personal information", "Not about this order", "Other"];

const stars = (n: number) => `${"★".repeat(n)}${"☆".repeat(5 - n)}`;

export function ReviewsScreen() {
  const [hidden, setHidden] = useState<0 | 1>(0);
  const [page, setPage] = useState(1);
  const reviews = useAdminReviews(hidden, page);
  const hide = useHideReview();
  const confirm = useConfirm();

  const onHide = async (review: AdminReview) => {
    const answer = await confirm({
      title: `Hide ${review.name}'s review of ${review.shop_name}?`,
      body: "Customers stop seeing it and it no longer counts in the rating. The audit log keeps who and why.",
      confirmLabel: "Hide review",
      danger: true,
      reasons: REASONS,
    });
    if (answer.ok && answer.reason) hide.mutate({ id: review.id, reason: answer.reason });
  };

  const columns: Column<AdminReview>[] = [
    { key: "shop", header: "Shop", cell: (r) => r.shop_name, sortBy: (r) => r.shop_name },
    {
      key: "rating",
      header: "Rating",
      cell: (r) => (
        <span aria-label={`${r.shop_rating} of 5`} className="text-base tracking-wider whitespace-nowrap text-warning">
          {stars(r.shop_rating)}
        </span>
      ),
      sortBy: (r) => r.shop_rating,
    },
    {
      key: "comment",
      header: "Comment",
      cell: (r) => (
        <span className="grid gap-1">
          <span>{r.comment || <span className="text-muted">No comment</span>}</span>
          <span className="text-xs text-muted">
            {r.name} · order #{r.order_id}
          </span>
          {r.shop_reply && <span className="text-xs">Shop: {r.shop_reply}</span>}
          {r.hidden && (
            <span className="justify-self-start rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-danger">
              Hidden: {r.hidden_reason}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "when",
      header: "Date",
      cell: (r) => new Date(r.created_at).toLocaleDateString("en-PH", { dateStyle: "medium" }),
      sortBy: (r) => r.created_at,
    },
    {
      key: "actions",
      header: "Actions",
      cell: (r) =>
        r.hidden ? null : (
          <Button variant="secondary" size="sm" disabled={hide.isPending} onClick={() => void onHide(r)}>
            Hide
          </Button>
        ),
    },
  ];

  return (
    <section aria-labelledby="reviews-heading" className="grid gap-6">
      <PageHeader
        title={<span id="reviews-heading">Reviews</span>}
        description="Every customer review. Hide abuse, spam or personal details with a reason; the audit log keeps who and why."
      >
        <div role="tablist" aria-label="Review views" className="flex gap-2">
          {(
            [
              [0, "Shown"],
              [1, "Hidden"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={hidden === value}
              onClick={() => {
                setHidden(value);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-bold",
                hidden === value ? "border-brand bg-brand text-on-fill" : "border-line bg-surface hover:bg-canvas",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </PageHeader>
      {hide.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(hide.error, "The review could not be hidden.")}
        </p>
      )}
      {reviews.isPending && <LoadingState label="Loading reviews…" />}
      {reviews.isError && (
        <ErrorState message="Reviews could not be loaded." onRetry={() => void reviews.refetch()} />
      )}
      {reviews.data && (
        <>
          <DataTable
            caption={hidden ? "Hidden reviews" : "Reviews"}
            rows={reviews.data.results}
            columns={columns}
            rowKey={(r) => r.id}
            rowLabel={(r) => `${r.name} on ${r.shop_name}`}
            searchText={(r) => `${r.shop_name} ${r.name} ${r.comment}`}
            empty={hidden ? "No hidden reviews." : "No reviews yet."}
          />
          {(page > 1 || reviews.data.next_page) && (
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
                Newer 50
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!reviews.data.next_page}
                onClick={() => setPage(page + 1)}
              >
                Older 50
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
