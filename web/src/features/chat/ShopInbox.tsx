"use client";

/** L1: the shop's chat inbox; any staff member can reply. Old inquiries
 * stay readable below. */
import { useState } from "react";

import { useShopInbox } from "@/api/chat";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { InquiriesInbox } from "@/features/support/InquiriesInbox";
import { cn } from "@/lib/cn";

import { ChatPanel } from "./ChatPanel";

export function ShopInbox() {
  const inbox = useShopInbox();
  const [openId, setOpenId] = useState<number | null>(null);
  const open = inbox.data?.find((row) => row.id === openId);

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">Chat</h1>
      <div className="grid gap-4 xl:grid-cols-[20rem_minmax(0,1fr)] xl:items-start">
        <Card className="grid gap-1 p-2">
          {inbox.data?.length === 0 && <EmptyState title="No chats yet." />}
          {inbox.data?.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => setOpenId(row.id)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-control px-3 py-2 text-left hover:bg-canvas",
                row.id === openId && "bg-canvas",
              )}
            >
              <span>
                <span className="block font-bold">{row.customer_name}</span>
                <span className="text-sm text-muted">
                  {row.order_id ? `Order #${row.order_id}` : "Question"}
                </span>
              </span>
              {row.unread > 0 && (
                <span
                  aria-label={`${row.unread} unread`}
                  className="rounded-full bg-danger px-2 text-xs font-bold text-surface"
                >
                  {row.unread}
                </span>
              )}
            </button>
          ))}
        </Card>
        {open ? (
          <ChatPanel key={open.id} conversationId={open.id} side="shop" title={open.customer_name} />
        ) : (
          <p className="text-muted">Pick a chat.</p>
        )}
      </div>
      <details>
        <summary className="cursor-pointer font-bold">Old inquiries</summary>
        <InquiriesInbox />
      </details>
    </div>
  );
}
