"use client";

/**
 * UI17: Messages in the top bar, like Messenger. The icon shows how many
 * conversations have unread messages; the panel lists the latest ten with
 * search and filters; a conversation opens as a chat window docked at the
 * bottom right (two at most; full screen on phones).
 */
import { MessageCircle, Minus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { type InboxThread, useInboxThreads } from "@/api/inbox";
import { cn } from "@/lib/cn";

import { useAdminTheme } from "../AdminRoot";
import { Conversation } from "./Conversation";

const FILTERS = ["All", "Unread", "Shops", "Riders"] as const;
type Filter = (typeof FILTERS)[number];
const MAX_WINDOWS = 2;

const ago = (iso: string | null) => {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
};

function matches(thread: InboxThread, filter: Filter, query: string) {
  if (filter === "Unread" && thread.unread === 0) return false;
  if (filter === "Shops" && thread.party_kind !== "shop") return false;
  if (filter === "Riders" && thread.party_kind !== "rider") return false;
  return thread.party_name.toLowerCase().includes(query.trim().toLowerCase());
}

type Window = { thread: InboxThread; min: boolean };

export function MessengerMenu() {
  const threads = useInboxThreads();
  const { theme } = useAdminTheme();
  const pathname = usePathname();
  // The panel belongs to the page it was opened on: navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [windows, setWindows] = useState<Window[]>([]);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const unread = (threads.data ?? []).filter((t) => t.unread > 0).length;

  const close = () => {
    setOpenOn(null);
    button.current?.focus();
  };
  const openChat = (thread: InboxThread) => {
    setOpenOn(null);
    setWindows((now) => [...now.filter((w) => w.thread.id !== thread.id), { thread, min: false }].slice(-MAX_WINDOWS));
  };
  const onPanelKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") return close();
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-thread]")];
    if (!items.length) return;
    event.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowDown" ? (at + 1) % items.length : (at <= 0 ? items.length : at) - 1;
    items[next]?.focus();
  };

  const shown = (threads.data ?? []).filter((t) => matches(t, filter, query)).slice(0, 10);

  return (
    <div className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? setOpenOn(null) : setOpenOn(pathname))}
        className="relative grid size-10 place-items-center rounded-full border border-ad-line bg-ad-surface text-ad-ink hover:bg-ad-bg"
      >
        <MessageCircle aria-hidden="true" className="size-5" />
        <span className="sr-only">{unread ? `Messages, ${unread} unread` : "Messages"}</span>
        {unread > 0 && (
          <span aria-hidden="true" className="ad-num absolute -top-1 -right-1 min-w-5 rounded-full bg-ad-red px-1 text-center text-xs font-bold text-ad-on-fill">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Messages"
          onKeyDown={onPanelKey}
          className="fixed inset-x-2 top-14 z-50 max-h-[80vh] overflow-y-auto rounded-xl border border-ad-line bg-ad-surface p-3 shadow-xl sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Messages</h2>
            <Link href="/admin/messages" onClick={() => setOpenOn(null)} className="text-sm font-semibold text-ad-green underline-offset-2 hover:underline">
              See all in Messages
            </Link>
          </div>
          <input
            type="search"
            aria-label="Search shops or riders"
            placeholder="Search shops or riders"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mb-2 min-h-10 w-full rounded-full border border-ad-line bg-ad-bg px-3 text-sm"
          />
          <div role="radiogroup" aria-label="Show" className="mb-2 flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={filter === f}
                onClick={() => setFilter(f)}
                className={cn("min-h-9 rounded-full px-3 text-sm font-semibold", filter === f ? "bg-ad-green-soft text-ad-green" : "text-ad-muted hover:bg-ad-bg")}
              >
                {f}
              </button>
            ))}
          </div>
          {threads.isError ? (
            <p className="p-3 text-sm">
              Couldn&apos;t load messages ·{" "}
              <button type="button" className="font-semibold underline" onClick={() => void threads.refetch()}>
                Try again
              </button>
            </p>
          ) : threads.isPending ? (
            <p className="p-3 text-sm text-ad-muted">Loading…</p>
          ) : !threads.data?.length ? (
            <p className="p-3 text-sm text-ad-muted">No messages yet. Use Message on a shop or rider page to start one.</p>
          ) : !shown.length ? (
            <p className="p-3 text-sm text-ad-muted">No conversations match.</p>
          ) : (
            <ul aria-label="Latest conversations" className="grid">
              {shown.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    data-thread=""
                    onClick={() => openChat(t)}
                    className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-ad-bg"
                  >
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-ad-green-soft font-bold text-ad-green">
                      {t.party_name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate", t.unread > 0 && "font-bold")}>{t.party_name}</span>
                      <span className={cn("block truncate text-sm", t.unread > 0 ? "font-semibold text-ad-ink" : "text-ad-muted")}>
                        {t.last_message} · {ago(t.last_at)}
                      </span>
                    </span>
                    {t.unread > 0 && (
                      <span className="size-2.5 shrink-0 rounded-full bg-ad-blue">
                        <span className="sr-only"> unread</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {windows.length > 0 &&
        createPortal(
          // Outside the page tree (the header blurs, which traps fixed boxes): keep the admin colours.
          <div data-admin="" data-theme={theme} className="pointer-events-none fixed inset-0 z-40 text-ad-ink flex items-end justify-end gap-3 sm:inset-auto sm:right-4 sm:bottom-0">
            {windows.map(({ thread, min }, index) => (
              <section
                key={thread.id}
                aria-label={`Chat with ${thread.party_name}`}
                className={cn(
                  "pointer-events-auto flex flex-col border border-ad-line bg-ad-surface shadow-2xl",
                  "h-full w-full sm:w-80 sm:rounded-t-xl",
                  min ? "sm:h-auto" : "sm:h-[28rem]",
                  // Phones: only the newest window, full screen.
                  index < windows.length - 1 && "hidden sm:flex",
                  min && "max-sm:h-auto max-sm:self-end",
                )}
              >
                <header className="flex items-center gap-2 border-b border-ad-line p-2">
                  <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-ad-green-soft text-sm font-bold text-ad-green">
                    {thread.party_name.charAt(0).toUpperCase()}
                  </span>
                  <h2 className="min-w-0 flex-1 truncate font-semibold">{thread.party_name}</h2>
                  <button
                    type="button"
                    aria-label={`Minimise chat with ${thread.party_name}`}
                    onClick={() => setWindows((now) => now.map((w) => (w.thread.id === thread.id ? { ...w, min: !w.min } : w)))}
                    className="grid size-9 place-items-center rounded-full hover:bg-ad-bg"
                  >
                    <Minus aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Close chat with ${thread.party_name}`}
                    onClick={() => setWindows((now) => now.filter((w) => w.thread.id !== thread.id))}
                    className="grid size-9 place-items-center rounded-full hover:bg-ad-bg"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </header>
                {!min && (
                  <div className="min-h-0 flex-1 p-2">
                    <Conversation id={thread.id} name={thread.party_name} readOnly={thread.read_only} />
                  </div>
                )}
              </section>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
