"use client";

/** UI77: one customer chat, full screen, opened from the inbox. */
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { useRiderChats } from "@/api/riderChats";
import { ChatBody } from "@/components/chat/RiderChat";

export function OrderChatPage({ orderId }: { orderId: number }) {
  const row = useRiderChats().data?.find((chat) => chat.kind === "order" && chat.order_id === orderId);
  return (
    <section className="mx-auto flex h-[calc(100dvh-12rem)] min-h-[26rem] w-full max-w-2xl flex-col overflow-hidden rounded-card border border-line bg-surface shadow-raised xl:h-[calc(100dvh-9rem)]">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link href="/rider/messages" className="-ml-2 grid size-10 shrink-0 place-items-center rounded-control hover:bg-canvas">
          <ArrowLeft aria-hidden="true" className="size-5" />
          <span className="sr-only">Back to Messages</span>
        </Link>
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand">
          {(row?.title ?? "C").slice(0, 1).toUpperCase()}
        </span>
        <div className="grid min-w-0">
          <h1 className="truncate text-base leading-tight font-semibold">{row?.title ?? "Customer"}</h1>
          <p className="truncate text-xs text-muted">{row?.subtitle ?? `Order #${orderId}`}</p>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <ChatBody side="rider" orderId={orderId} fill />
      </div>
    </section>
  );
}
