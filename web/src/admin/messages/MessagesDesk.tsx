"use client";

/** UI16-5 Messages: conversations with shops and riders (left) and the open one (right). */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { useInboxThreads } from "@/api/inbox";
import { cn } from "@/lib/cn";

import { PageHeader } from "../ui/page-header";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { Conversation } from "./Conversation";

const ago = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "";

export function MessagesDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const threads = useInboxThreads();
  const [picked, setPicked] = useState<number | null>(() => Number(params.get("thread")) || null);
  const openId = picked;
  const open = threads.data?.find((t) => t.id === openId);
  return (
    <div className="grid gap-6">
      <PageHeader title="Messages" description="Talk with shops and riders in the app. They see it as Openow support." />
      {threads.isPending ? (
        <Skeleton label="Loading conversations" lines={6} />
      ) : threads.isError ? (
        <ErrorState message="Conversations could not be loaded." onRetry={() => void threads.refetch()} />
      ) : threads.data.length === 0 ? (
        <EmptyState title="No conversations yet. Use Message on a shop's or rider's page." />
      ) : (
        <div className="grid min-h-[60vh] overflow-hidden rounded-xl border border-ad-line bg-ad-surface lg:grid-cols-[20rem_minmax(0,1fr)]">
          <ul aria-label="Conversations" className={cn("overflow-y-auto border-ad-line lg:border-r", open && "max-lg:hidden")}>
            {threads.data.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-current={t.id === openId || undefined}
                  onClick={() => {
                    setPicked(t.id);
                    router.replace(`${pathname}?thread=${t.id}`, { scroll: false });
                  }}
                  className={cn("grid w-full gap-0.5 border-b border-ad-line px-4 py-3 text-left hover:bg-ad-raised", t.id === openId && "bg-ad-green-soft")}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{t.party_name}</span>
                    {t.unread > 0 && (
                      <span className="ad-num rounded-full bg-ad-green px-2 text-xs font-bold text-ad-on-fill">
                        {t.unread}
                        <span className="sr-only"> unread</span>
                      </span>
                    )}
                  </span>
                  <span className="truncate text-sm text-ad-muted">{t.last_message}</span>
                  <span className="text-xs text-ad-muted">
                    {t.party_kind === "shop" ? "Shop" : "Rider"} · {ago(t.last_at)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <section aria-label={open ? `Conversation with ${open.party_name}` : "No conversation open"} className={cn("grid min-h-[60vh]", !open && "max-lg:hidden")}>
            {open ? (
              <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)]">
                <header className="flex items-center gap-2 border-b border-ad-line px-4 py-3">
                  <button type="button" className="text-sm font-semibold text-ad-green lg:hidden" onClick={() => {
                      setPicked(null);
                      router.replace(pathname, { scroll: false });
                    }}>
                    ‹ All
                  </button>
                  <h2 className="font-bold">{open.party_name}</h2>
                </header>
                <Conversation id={open.id} name={open.party_name} readOnly={open.read_only} />
              </div>
            ) : (
              <p className="m-auto text-ad-muted">Choose a conversation.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
