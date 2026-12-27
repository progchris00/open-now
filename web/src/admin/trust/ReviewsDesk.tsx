"use client";

/**
 * UI4-8 Reviews: every review, Shown or Hidden (in the URL). Hiding needs a
 * reason (audited); a hidden review stays listed with its reason.
 * UI23-2: tiles, Show (All / Low / No reply / Hidden) and Stars lists on the
 * left with counts, search and dates above; every filter runs on the server.
 */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { type AdminReview, pickTiles, useAdminReviews, useHideReview, usePageView, useReviewSummary } from "@/api/admin";
import { DateRangeInput } from "@/components/ui/date-range-input";
import { EyeOff, List, MessageSquareOff, ThumbsDown } from "lucide-react";
import { errorMessage } from "@/api/client";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { Field, Input } from "../ui/field";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { useToast } from "../ui/toast";
import { Drawer } from "../ui/drawer";
import { PageHeader } from "../ui/page-header";
import { useCan } from "../shell/useRole";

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
  // UI23-5: no ?show= → this admin's saved list.
  const view = usePageView("reviews");
  const rawShow = params.get("show") ?? (view?.list === "all" ? "" : (view?.list ?? ""));
  const show = ["low", "no_reply", "hidden"].includes(rawShow) ? rawShow : "all";
  const rawStars = params.get("stars") ?? "";
  const stars = /^[1-5]$/.test(rawStars) ? rawStars : "";
  const hidden = show === "hidden";
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const reviews = useAdminReviews({ show, stars, q: q.trim(), start, end }, page);
  const summary = useReviewSummary();
  const sum = summary.data;
  const go = (changes: Record<string, string>) => {
    const query = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) query.set(key, value);
      else query.delete(key);
    }
    setPage(1);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };
  // UI27-0: a review opens in a drawer (?open=review-<id>), page kept.
  const openId = Number((params.get("open") ?? "").replace(/^review-/, "")) || null;
  const setOpen = (id: number | null) => {
    const query = new URLSearchParams(params.toString());
    if (id) query.set("open", `review-${id}`);
    else query.delete("open");
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };
  const filtered = Boolean(stars || q.trim() || start);
  const hide = useHideReview();
  const canChange = useCan("trust");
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
          {r.hidden && (
            <Badge tone="red" className="justify-self-start">
              Hidden: {r.hidden_reason}
            </Badge>
          )}
        </span>
      ),
    },
    {
      key: "when",
      header: "Date",
      cell: (r) => new Date(r.created_at).toLocaleDateString("en-PH", { dateStyle: "medium" }),
      sortBy: (r) => r.created_at,
      wide: true,
    },
    {
      key: "actions",
      header: "Action",
      cell: (r) =>
        r.hidden || !canChange ? null : (
          <Button variant="secondary" size="sm" disabled={hide.isPending} busy={hide.isPending} onClick={() => void onHide(r)}>
            Hide
          </Button>
        ),
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader title={<>Reviews</>} description={<>Every customer review. Hide abuse, spam or personal details with a reason.</>} />
      <StatTiles
        label="Reviews at a glance"
        loading={summary.isPending}
        tiles={pickTiles(
          [
            { key: "shop", label: "Shop rating", value: sum ? (sum.shop_average === null ? "No data" : `${sum.shop_average}★`) : "–", sub: "last 30 days" },
            { key: "rider", label: "Rider rating", value: sum ? (sum.rider_average === null ? "No data" : `${sum.rider_average}★`) : "–", sub: "last 30 days" },
            { key: "week", label: "Reviews this week", value: sum?.week ?? "–" },
            { key: "low", label: "Low ratings", value: sum?.low ?? "–", sub: "1–2★, last 30 days", tone: sum && sum.low > 0 ? "amber" : "plain" },
            { key: "hidden", label: "Hidden", value: sum?.hidden ?? "–" },
          ],
          view?.tiles,
        )}
      />
      {summary.isError && <ErrorState message="The totals could not be loaded." onRetry={() => void summary.refetch()} />}
      {hide.isError && (
        <p role="alert" className="text-ad-red">
          {errorMessage(hide.error, "The review could not be hidden.")}
        </p>
      )}
      <FilterRail
        filters={
          <>
            <ShowFilter
              value={show}
              onChange={(next) => go({ show: next === "all" ? "" : next })}
              options={[
                { value: "all", label: "All shown", icon: List, count: sum?.all },
                { value: "low", label: "Low ratings", icon: ThumbsDown, count: sum?.low },
                { value: "no_reply", label: "No reply from shop", icon: MessageSquareOff, count: sum?.no_reply },
                { value: "hidden", label: "Hidden", icon: EyeOff, count: sum?.hidden },
              ]}
            />
            <ShowFilter
              label="Stars"
              value={stars}
              onChange={(next) => go({ stars: next })}
              options={[{ value: "", label: "Any rating" }, ...["5", "4", "3", "2", "1"].map((n) => ({ value: n, label: `${n}★`, count: sum?.by_stars[n] }))]}
            />
          </>
        }
        search={
          <Input
            type="search"
            aria-label="Find a review"
            placeholder="Shop, order # or words"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        }
        active={start || end ? 1 : 0}
        onClear={() => {
          setStart("");
          setEnd("");
          setPage(1);
        }}
        bar={
          <>
            <Field label="Dates" className="w-full sm:w-72">
              <DateRangeInput
                tone="admin"
                from={start}
                to={end}
                onChange={(a, b) => {
                  setStart(a);
                  setEnd(b);
                  setPage(1);
                }}
              />
            </Field>
          </>
        }
      >
        {reviews.isPending ? (
          <Skeleton label="Loading reviews" lines={5} />
        ) : reviews.isError ? (
          <ErrorState message="Reviews could not be loaded." onRetry={() => void reviews.refetch()} />
        ) : (
          <>
            <p className="ad-num text-sm text-ad-muted">
              {reviews.data.count} {reviews.data.count === 1 ? "review" : "reviews"}
            </p>
            <Table
              caption={hidden ? "Hidden reviews" : "Reviews"}
              prefKey="reviews"
              rows={reviews.data.results}
              columns={columns}
              rowKey={(r) => r.id}
              rowLabel={(r) => `${r.name} on ${r.shop_name}`}
              onOpen={(r) => setOpen(r.id)}
              openKey={openId}
              empty={filtered ? "No reviews match." : hidden ? "No hidden reviews." : show === "all" ? "No reviews yet." : "No reviews here."}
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
      </FilterRail>
      {(() => {
        const r = reviews.data?.results.find((x) => x.id === openId);
        if (!r) return null;
        return (
          <Drawer title={`${r.name}'s review of ${r.shop_name}`} onClose={() => setOpen(null)}>
            <div className="grid gap-5">
              <section aria-label="Ratings" className="grid gap-1">
                <Stars value={r.shop_rating} label="Shop" />
                <span className="text-sm text-ad-muted">{r.rider_rating !== null ? `Rider ${r.rider_rating} of 5` : "No rider rating"}</span>
              </section>
              <section aria-labelledby="review-words" className="grid gap-1">
                <h3 id="review-words" className="font-bold">
                  What the customer wrote
                </h3>
                <p className="whitespace-pre-line">{r.comment || <span className="text-ad-muted">No comment</span>}</p>
                <p className="text-sm text-ad-muted">
                  {r.name} · {new Date(r.created_at).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })}
                </p>
              </section>
              <section aria-labelledby="review-reply" className="grid gap-1">
                <h3 id="review-reply" className="font-bold">
                  The shop&apos;s reply
                </h3>
                <p className="whitespace-pre-line">{r.shop_reply || <span className="text-ad-muted">No reply from the shop yet.</span>}</p>
              </section>
              {r.hidden && (
                <Badge tone="red" className="justify-self-start">
                  Hidden: {r.hidden_reason}
                </Badge>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Link href={`/admin/orders?open=order-${r.order_id}`} className="font-semibold text-ad-green hover:underline">
                  Open order #{r.order_id}
                </Link>
                {!r.hidden && canChange && (
                  <Button variant="danger" size="sm" disabled={hide.isPending} busy={hide.isPending} onClick={() => void onHide(r)}>
                    Hide review
                  </Button>
                )}
              </div>
            </div>
          </Drawer>
        );
      })()}
    </div>
  );
}
