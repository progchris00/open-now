"use client";

/** L1: "Message the shop" on the shop page and the chat on an order page.
 * Signed-in customers only (numbers are verified by SMS code). */
import Link from "next/link";
import { useState } from "react";

import { useMe } from "@/api/auth";
import { useOpenChat } from "@/api/chat";
import { errorMessage } from "@/api/client";
import { Button, buttonVariants } from "@/components/ui/button";

import { ChatPanel } from "./ChatPanel";

export function MessageShop({
  shopId,
  shopName,
  orderId,
}: {
  shopId: number;
  shopName: string;
  orderId?: number;
}) {
  const me = useMe();
  const open = useOpenChat();
  const [id, setId] = useState<number | null>(null);

  if (!me.data) {
    if (orderId) return null;
    return (
      <Link href="/sign-in" className={buttonVariants({ variant: "secondary", className: "justify-self-start" })}>
        Sign in to message the shop
      </Link>
    );
  }
  if (id !== null) return <ChatPanel conversationId={id} side="customer" title={shopName} />;
  return (
    <div className="grid gap-1">
      <Button
        variant="secondary"
        className="justify-self-start"
        disabled={open.isPending}
        onClick={() =>
          open.mutate(
            { shop_id: shopId, ...(orderId ? { order_id: orderId } : {}) },
            { onSuccess: (chat) => setId(chat.id) },
          )
        }
      >
        {orderId ? "Chat with the shop" : "Message the shop"}
      </Button>
      {open.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(open.error, "The chat could not be opened.")}
        </p>
      )}
    </div>
  );
}
