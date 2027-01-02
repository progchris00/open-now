"use client";

/** UI16-5: "Message" on a shop's or rider's page opens the conversation in a side drawer. */
import { MessagesSquare, X } from "lucide-react";
import { useId, useState } from "react";

import { useInboxThreadFor } from "@/api/inbox";

import { Button, IconButton } from "../ui/button";
import { Conversation } from "./Conversation";

export function MessageButton({ party, name, size = "sm" }: { party: { shop?: number; rider?: number }; name: string; size?: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const thread = useInboxThreadFor(party, open);
  const id = useId();
  return (
    <>
      <Button variant="secondary" size={size} onClick={() => setOpen(true)}>
        <MessagesSquare aria-hidden="true" className="size-4" /> Message
      </Button>
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby={id}
          className="fixed inset-x-0 bottom-0 z-50 grid h-[75vh] grid-rows-[auto_minmax(0,1fr)] rounded-t-2xl border border-ad-line bg-ad-surface shadow-2xl lg:inset-y-0 lg:right-0 lg:left-auto lg:h-auto lg:w-[26rem] lg:rounded-none lg:rounded-l-2xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-ad-line px-4 py-3">
            <h2 id={id} className="font-bold">
              Messages with {name}
            </h2>
            <IconButton label="Close" onClick={() => setOpen(false)}>
              <X aria-hidden="true" className="size-5" />
            </IconButton>
          </header>
          {thread.data ? <Conversation id={thread.data.id} name={name} readOnly={thread.data.read_only} /> : <p className="p-4 text-ad-muted">Opening…</p>}
        </div>
      )}
    </>
  );
}
