"use client";

/**
 * UI19-1 Messages, like Facebook Messenger: chats on the left (avatar, last
 * line, time, unread dot), the open chat in the middle (bubbles, Seen, a pill
 * composer) and the shop's or rider's details on the right (xl and wider).
 * Phones: the list, then the chat full screen with a back arrow.
 */
import {
  ArrowLeft,
  ExternalLink,
  PanelRightClose,
  PanelRightOpen,
  Search,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { type InboxThread, useInboxThreads } from "@/api/inbox";
import { cn } from "@/lib/cn";

import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { Avatar } from "./Avatar";
import { Conversation } from "./Conversation";

const FILTERS = ["All", "Unread", "Shops", "Riders", "Customers"] as const;
type Filter = (typeof FILTERS)[number];

/** "5m", "2h", "Mon", "Dec 3": short, like Messenger. */
export function shortAgo(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  const minutes = Math.max(0, Math.round((now - then) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  const zone = { timeZone: "Asia/Manila" } as const;
  if (minutes < 60 * 24 * 7)
    return new Intl.DateTimeFormat("en-US", {
      ...zone,
      weekday: "short",
    }).format(then);
  return new Intl.DateTimeFormat("en-US", {
    ...zone,
    month: "short",
    day: "numeric",
  }).format(then);
}

export const preview = (t: InboxThread) =>
  t.last_side === "admin" ? `You: ${t.last_message}` : t.last_message;
/** UI57: customers write only from the locked screen (account disabled). */
export const kindLabel = (t: InboxThread) =>
  t.party_kind === "shop" ? "Shop" : t.party_kind === "customer" ? "Customer" : "Rider";
export const hasPage = (t: InboxThread) => t.party_kind !== "customer";
export const pageOf = (t: InboxThread) =>
  t.party_kind === "shop"
    ? `/admin/shops/${t.party_id}`
    : `/admin/riders/${t.party_id}`;

function keep(t: InboxThread, filter: Filter, query: string) {
  if (filter === "Unread" && t.unread === 0) return false;
  if (filter === "Shops" && t.party_kind !== "shop") return false;
  if (filter === "Riders" && t.party_kind !== "rider") return false;
  if (filter === "Customers" && t.party_kind !== "customer") return false;
  return t.party_name.toLowerCase().includes(query.trim().toLowerCase());
}

export function MessagesDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const threads = useInboxThreads();
  const [picked, setPicked] = useState<number | null>(
    () => Number(params.get("thread")) || null,
  );
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [details, setDetails] = useState(true);
  const open = threads.data?.find((t) => t.id === picked);
  const pick = (id: number | null) => {
    setPicked(id);
    router.replace(id ? `${pathname}?thread=${id}` : pathname, {
      scroll: false,
    });
  };

  if (threads.isPending) return <Skeleton label="Loading chats" lines={6} />;
  if (threads.isError)
    return (
      <ErrorState
        message="Chats could not be loaded."
        onRetry={() => void threads.refetch()}
      />
    );
  if (threads.data.length === 0) {
    return (
      <div className="grid gap-4">
        <h1 className="text-2xl font-bold">Chats</h1>
        <EmptyState title="No chats yet. Use Message on a shop's or rider's page." />
      </div>
    );
  }
  const shown = threads.data.filter((t) => keep(t, filter, query));

  return (
    <>
      <h1 className="sr-only">Messages</h1>
      <div
        className={cn(
          "grid h-[calc(100dvh-9rem)] min-h-[32rem] overflow-hidden rounded-xl border border-ad-line bg-ad-surface",
          "lg:grid-cols-[22.5rem_minmax(0,1fr)]",
          open && details && "xl:grid-cols-[22.5rem_minmax(0,1fr)_18rem]",
        )}
      >
        {/* Chats */}
        <div
          className={cn(
            "grid min-h-0 grid-rows-[auto_minmax(0,1fr)] border-ad-line lg:border-r",
            open && "max-lg:hidden",
          )}
        >
          <div className="grid gap-2 p-3">
            <h2 className="text-2xl font-bold">Chats</h2>
            <span className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ad-muted" />
              <input
                type="search"
                aria-label="Search chats"
                placeholder="Search Messages"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-h-10 w-full rounded-full border-0 bg-ad-raised pr-4 pl-9 text-sm"
              />
            </span>
            <div
              role="radiogroup"
              aria-label="Show"
              className="flex flex-wrap gap-1"
            >
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={filter === f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "min-h-9 rounded-full px-3 text-sm font-semibold",
                    filter === f
                      ? "bg-ad-green-soft text-ad-green"
                      : "text-ad-muted hover:bg-ad-raised",
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <ul aria-label="Chats" className="overflow-y-auto px-2 pb-2">
            {shown.length === 0 && (
              <li className="p-4 text-sm text-ad-muted">No chats match.</li>
            )}
            {shown.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-current={t.id === picked || undefined}
                  onClick={() => pick(t.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-ad-raised",
                    t.id === picked &&
                      "bg-ad-green-soft hover:bg-ad-green-soft",
                  )}
                >
                  <Avatar name={t.party_name} photo={t.photo} />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate",
                        t.unread > 0 ? "font-bold" : "font-medium",
                      )}
                    >
                      {t.party_name}
                    </span>
                    <span
                      className={cn(
                        "flex gap-1 text-sm",
                        t.unread > 0
                          ? "font-semibold text-ad-ink"
                          : "text-ad-muted",
                      )}
                    >
                      <span className="truncate">{preview(t)}</span>
                      <span className="shrink-0">· {shortAgo(t.last_at)}</span>
                    </span>
                  </span>
                  {t.unread > 0 && (
                    <span className="size-3 shrink-0 rounded-full bg-ad-blue">
                      <span className="sr-only">{t.unread} unread</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Chat */}
        <section
          aria-label={open ? `Chat with ${open.party_name}` : "No chat open"}
          className={cn("grid min-h-0 min-w-0", !open && "max-lg:hidden")}
        >
          {open ? (
            <div className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)]">
              <header className="flex items-center gap-3 border-b border-ad-line px-3 py-2">
                <button
                  type="button"
                  aria-label="Back to chats"
                  onClick={() => pick(null)}
                  className="grid size-10 place-items-center rounded-full hover:bg-ad-raised lg:hidden"
                >
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </button>
                <Avatar name={open.party_name} photo={open.photo} size="sm" />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-bold">{open.party_name}</h2>
                  <p className="text-xs text-ad-muted">
                    {kindLabel(open)}
                  </p>
                </div>
                {hasPage(open) && (
                <Link
                  href={pageOf(open)}
                  aria-label={`Open ${open.party_kind} page`}
                  className="grid size-10 place-items-center rounded-full text-ad-green hover:bg-ad-raised"
                >
                  <ExternalLink aria-hidden="true" className="size-5" />
                </Link>
                )}
                <button
                  type="button"
                  aria-label={details ? "Hide details" : "Show details"}
                  aria-pressed={details}
                  onClick={() => setDetails(!details)}
                  className="hidden size-10 place-items-center rounded-full text-ad-green hover:bg-ad-raised xl:grid"
                >
                  {details ? (
                    <PanelRightClose aria-hidden="true" className="size-5" />
                  ) : (
                    <PanelRightOpen aria-hidden="true" className="size-5" />
                  )}
                </button>
              </header>
              <Conversation
                id={open.id}
                name={open.party_name}
                readOnly={open.read_only}
                seenAt={open.party_read_at}
              />
            </div>
          ) : (
            <p className="m-auto text-ad-muted">Choose a chat.</p>
          )}
        </section>

        {/* Details */}
        {open && details && (
          <aside
            aria-label="Details"
            className="hidden min-h-0 overflow-y-auto border-l border-ad-line p-4 text-center xl:grid xl:content-start xl:gap-3"
          >
            <div className="justify-self-center">
              <Avatar name={open.party_name} photo={open.photo} size="lg" />
            </div>
            <div>
              <p className="text-lg font-bold">{open.party_name}</p>
              <p className="text-sm text-ad-muted">
                {kindLabel(open)}
              </p>
            </div>
            {open.read_only && (
              <p className="rounded-lg bg-ad-amber-soft p-2 text-sm text-ad-amber-ink">
                Disabled: the chat is closed.
              </p>
            )}
            <nav aria-label="Go to" className="grid gap-1 text-left">
              {hasPage(open) && (
              <Link
                href={pageOf(open)}
                className="rounded-lg px-3 py-2 font-semibold hover:bg-ad-raised"
              >
                Open {open.party_kind} page
              </Link>
              )}
              <Link
                href="/admin/orders"
                className="rounded-lg px-3 py-2 font-semibold hover:bg-ad-raised"
              >
                Orders
              </Link>
              <Link
                href="/admin/approvals"
                className="rounded-lg px-3 py-2 font-semibold hover:bg-ad-raised"
              >
                Approvals
              </Link>
            </nav>
          </aside>
        )}
      </div>
    </>
  );
}
