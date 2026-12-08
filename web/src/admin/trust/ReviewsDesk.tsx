"use client";

/**
 * UI4-8 Reviews: every review, Shown or Hidden (in the URL). Hiding needs a
 * reason (audited); a hidden review stays listed with its reason.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { type AdminReview, useAdminReviews, useHideReview } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { Tabs } from "../ui/tabs";
import { useToast } from "../ui/toast";

export const REASONS = ["Abuse or insults", "Spam", "Personal information", "Not about this order", "Other"];

function Stars({ value, label }: { value: number; label: string }) {
  return (
    <span role="img" aria-label={`${label} ${value} of 5`} className="whitespace-nowrap">
      <span aria-hidden="true" className="text-ad-green">
        {"★".repeat(value)}
      </span>
      <span aria-hidden="true" className="text-ad-line">
        {"★".repeat(5 - value)}
      </span>
    </span>
  );
}

export function ReviewsDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const hidden: 0 | 1 = params.get("show") === "hidden" ? 1 : 0;
  const [page, setPage] = useState(1);
  const reviews = useAdminReviews(hidden, page);
  const hide = useHideReview();
  const confirm = useAdminConfirm();
  const toast = useToast();

  const onHide = async (review: AdminReview) => {
    const answer = await confirm({
      title: `Hide ${review.name}'s review of ${review.shop_name}?`,
      body: "Customers stop seeing it and it no longer counts in the rating.",
      confirmLabel: "Hide review",
      danger: true,
      change: { before: "Shown", after: "Hidden" },
      reasons: REASONS,
    });
    if (answer.ok && answer.reason) hide.mutate({ id: review.id, reason: answer.reason }, { onSuccess: () => toast("Review hidden") });
  };

  const columns: Column<AdminReview>[] = [
    { key: "shop", header: "Shop", cell: (r) => r.shop_name, sortBy: (r) => r.shop_name },
    {
      key: "rating",
      header: "Rating",
      cell: (r) => (
        <span className="grid gap-0.5">
          <Stars value={r.shop_rating} label="Shop" />
          {r.rider_rating !== null && <span className="text-sm text-ad-muted">Rider {r.rider_rating} of 5</span>}
        </span>
      ),
      sortBy: (r) => r.shop_rating,
    },
    {
      key: "comment",
      header: "Comment",
      cell: (r) => (
        <span className="grid gap-1">
          <span>{r.comment || <span className="text-ad-muted">No comment</span>}</span>
          <span className="text-sm text-ad-muted">
            {r.name}, order #{r.order_id}
          </span>
          {r.shop_reply && <span className="text-sm">Shop replied: {r.shop_reply}</span>}
          {r.hidden && <Badge tone="red" className="justify-self-start">Hidden: {r.hidden_reason}</Badge>}
        </span>
      ),
    },
    { key: "when", header: "Date", cell: (r) => new Date(r.created_at).toLocaleDateString("en-PH", { dateStyle: "medium" }), sortBy: (r) => r.created_at, wide: true },
    {
      key: "actions",
      header: "Action",
      cell: (r) =>
        r.hidden ? null : (
          <Button variant="secondary" size="sm" disabled={hide.isPending} onClick={() => void onHide(r)}>
            Hide
          </Button>
        ),
    },
  ];

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-[30px] leading-tight font-bold">Reviews</h1>
        <p className="text-ad-muted">Every customer review. Hide abuse, spam or personal details with a reason.</p>
      </header>
      <Tabs
        label="Reviews"
        value={hidden ? "hidden" : "shown"}
        onChange={(next) => {
          setPage(1);
          router.replace(`${pathname}?show=${next}`, { scroll: false });
        }}
        tabs={[
          { value: "shown", label: "Shown" },
          { value: "hidden", label: "Hidden" },
        ]}
      />
      {hide.isError && (
        <p role="alert" className="text-ad-red">
          {errorMessage(hide.error, "The review could not be hidden.")}
        </p>
      )}
      {reviews.isPending ? (
        <Skeleton label="Loading reviews" lines={5} />
      ) : reviews.isError ? (
        <ErrorState message="Reviews could not be loaded." onRetry={() => void reviews.refetch()} />
      ) : (
        <>
          <Table
            caption={hidden ? "Hidden reviews" : "Reviews"}
            rows={reviews.data.results}
            columns={columns}
            rowKey={(r) => r.id}
            rowLabel={(r) => `${r.name} on ${r.shop_name}`}
            searchText={(r) => `${r.shop_name} ${r.comment} ${r.name}`}
            pageSize={100}
            empty={hidden ? "No hidden reviews." : "No reviews yet."}
          />
          {(page > 1 || reviews.data.next_page) && (
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
                Newer
              </Button>
              <span className="ad-num text-sm text-ad-muted">Page {page}</span>
              <Button variant="secondary" size="sm" disabled={!reviews.data.next_page} onClick={() => setPage(reviews.data.next_page ?? page)}>
                Older
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
