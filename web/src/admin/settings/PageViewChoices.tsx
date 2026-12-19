"use client";

/**
 * UI23-5 Settings → page views: which tiles Cash & payments, Monthly bills,
 * Complaints and Reviews show (2–5, drag to order), and what each page (and
 * Reports) opens on. Per admin and view-only: what you see first, never a
 * rule or a money setting. A link with its own ?tab= or ?month= still wins.
 */
import { useState } from "react";

import { type PageName, type PageViews, usePageViews, useSetPageView } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { SaveBar } from "./SaveBar";
import { type ChoiceRow, SortableChoiceList } from "./SortableChoiceList";

type Option = [value: string, label: string, help?: string];

const TILES: Record<"money" | "bills" | "complaints" | "reviews" | "orders", Record<string, [string, string]>> = {
  orders: {
    today: ["Orders today", "Placed today, vs the same day last week"],
    needs_rider: ["Needs a rider now", "Ready orders with no rider"],
    in_progress: ["In progress now", "Accepted and on their way"],
    delivered: ["Delivered today", "Placed today and delivered"],
    ended: ["Cancelled or failed today", "Placed today and ended"],
  },
  money: {
    cash: ["Cash problems", "Orders whose cash didn't match"],
    payments: ["Payments to check", "Online payments that need you"],
    returns: ["Returns waiting", "Items going back to shops"],
    carry: ["Cash riders carry", "Everything riders hold now"],
    today: ["Collected today", "Cash collected from customers today"],
  },
  bills: {
    billed: ["Billed", "The month's bills, added up"],
    collected: ["Collected", "Payments recorded on them"],
    open: ["Still open", "What shops still owe"],
    overdue: ["Overdue", "Open bills past their due date"],
    shops: ["Shops billed", "How many shops got a bill"],
  },
  complaints: {
    open: ["Open now", "Complaints waiting for you"],
    old: ["Older than 24 h", "Open ones waiting over a day"],
    week: ["Resolved this week", "Closed in the last 7 days"],
    took: ["Time to resolve", "Average this month"],
    blocked: ["Blocked numbers", "Numbers that can't order"],
  },
  reviews: {
    shop: ["Shop rating", "Average, last 30 days"],
    rider: ["Rider rating", "Average, last 30 days"],
    week: ["Reviews this week", "Shown reviews, last 7 days"],
    low: ["Low ratings", "1–2★, last 30 days"],
    hidden: ["Hidden", "Reviews you hid"],
  },
};

/** What each page opens on (fields other than tiles). */
const START: Record<PageName, { field: string; label: string; options: Option[] }[]> = {
  money: [{ field: "list", label: "Open on", options: [["cash", "Cash problems"], ["payments", "Online payments"], ["returns", "Returns"], ["totals", "Day totals"]] }],
  bills: [
    {
      field: "status",
      label: "Show first",
      options: [["auto", "Overdue if any, else all", "Recommended"], ["all", "All shops"], ["overdue", "Overdue"], ["open", "Open"], ["paid", "Paid"]],
    },
    { field: "month", label: "Month", options: [["last_full", "The last full month", "Recommended: bills are made after a month ends"], ["this", "This month (so far)"]] },
  ],
  complaints: [
    { field: "list", label: "Open on", options: [["open", "Open"], ["resolved", "Resolved"], ["all", "All"]] },
    { field: "order", label: "Order", options: [["oldest", "Oldest first", "Recommended: the longest wait first"], ["newest", "Newest first"]] },
    { field: "show_blocks", label: "Blocked numbers in the list", options: [["true", "Show"], ["false", "Hide"]] },
  ],
  reviews: [{ field: "list", label: "Open on", options: [["all", "All shown"], ["low", "Low ratings"], ["no_reply", "No reply from shop"], ["hidden", "Hidden"]] }],
  orders: [],
  reports: [
    {
      field: "section",
      label: "Open on",
      options: [
        ["overview", "Overview"],
        ["orders", "Orders"],
        ["sales", "Sales"],
        ["speed", "Speed"],
        ["delivery", "Delivery"],
        ["customers", "Customers"],
        ["money", "Money"],
        ["trust", "Complaints & ratings"],
        ["shops", "Shops & areas"],
      ],
    },
    { field: "range", label: "Dates", options: [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["month", "This month"]] },
    { field: "compare", label: "Compare with the previous period", options: [["true", "On"], ["false", "Off"]] },
  ],
};

export const PAGE_TITLES: Record<PageName, string> = {
  orders: "Orders",
  money: "Cash & payments",
  bills: "Monthly bills",
  complaints: "Complaints",
  reviews: "Reviews",
  reports: "Reports",
};

function useView(page: PageName) {
  const views = usePageViews();
  const save = useSetPageView();
  const toast = useToast();
  const put = (body: PageViews[PageName], done: () => void) =>
    save.mutate(
      { page, body },
      {
        onSuccess: () => {
          done();
          toast(`${PAGE_TITLES[page]} view saved.`);
        },
        onError: (error) => toast(errorMessage(error, "Your view could not be saved.")),
      },
    );
  return { views, saving: save.isPending, put };
}

function Wait({ views }: { views: ReturnType<typeof usePageViews> }) {
  if (views.isError) return <ErrorState message="Your page views could not be loaded." onRetry={() => void views.refetch()} />;
  return <Skeleton label="Loading your page views" lines={4} />;
}

export function TileChoices({ page }: { page: keyof typeof TILES }) {
  const { views, saving, put } = useView(page);
  const tiles = TILES[page];
  if (!views.data) return <Wait views={views} />;
  const current = views.data[page];
  return (
    <SortableChoiceList
      title="Tiles on top"
      headingId={`${page}-tiles`}
      intro={`The figures at the top of ${PAGE_TITLES[page]}, between 2 and 5. Drag ⋮⋮ to reorder.`}
      noun="tile"
      allKeys={Object.keys(tiles)}
      nameOf={(k) => tiles[k]?.[0] ?? k}
      describe={(k) => tiles[k]?.[1] ?? ""}
      saved={current.tiles.map((key) => ({ key }))}
      defaults={Object.keys(tiles).map((key) => ({ key }))}
      resetTitle="Show all five tiles again?"
      resetBody="In their usual order. Save to keep it."
      addBody="It shows at the end of the tiles; drag it to change its place."
      removeBody={`It stops showing on ${PAGE_TITLES[page]}.`}
      emptyText="Keep at least 2 tiles."
      min={2}
      saving={saving}
      onSave={(rows: ChoiceRow[], done) => put({ ...current, tiles: rows.map((r) => r.key) } as PageViews[PageName], done)}
    />
  );
}

const asText = (value: unknown) => String(value);
const fromText = (field: string, value: string): unknown => (field === "compare" || field === "show_blocks" ? value === "true" : value);

export function StartChoices({ page }: { page: PageName }) {
  const { views, saving, put } = useView(page);
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  if (!views.data) return <Wait views={views} />;
  const saved = views.data[page] as Record<string, unknown>;
  const value = draft ?? saved;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);
  const defaults: Record<PageName, Record<string, unknown>> = {
    money: { list: "cash" },
    bills: { status: "auto", month: "last_full" },
    complaints: { list: "open", order: "oldest", show_blocks: true },
    reviews: { list: "all" },
    orders: {},
    reports: { section: "overview", range: "7", compare: true },
  };
  return (
    <section aria-labelledby={`${page}-start`} className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-4">
      <header>
        <h2 id={`${page}-start`} className="text-[19px] font-bold">
          What it opens on
        </h2>
        <p className="text-ad-muted">Where {PAGE_TITLES[page]} starts for you. A link that names a list or a date still opens that.</p>
      </header>
      {START[page].map(({ field, label, options }) => (
        <div key={field} role="radiogroup" aria-label={label} className="grid gap-1.5">
          <span className="font-semibold">{label}</span>
          {options.map(([option, text, help]) => (
            <label key={option} className="flex items-start gap-2">
              <input
                type="radio"
                name={`${page}-${field}`}
                className="mt-1 size-4 accent-ad-green"
                checked={asText(value[field]) === option}
                onChange={() => setDraft({ ...value, [field]: fromText(field, option) })}
              />
              <span>
                {text}
                {help && <span className="block text-sm text-ad-muted">{help}</span>}
              </span>
            </label>
          ))}
        </div>
      ))}
      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={() => put(value as PageViews[PageName], () => setDraft(null))}
        onDiscard={() => setDraft(null)}
        onReset={() => setDraft({ ...value, ...defaults[page] })}
      />
    </section>
  );
}
