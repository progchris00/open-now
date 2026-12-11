"use client";

/**
 * UI16-5: one conversation with a shop or rider, like a messenger. Openow's
 * messages on the right, theirs on the left; Enter sends, Shift+Enter makes
 * a new line. Checks for new messages every 15 seconds.
 */
import { useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { errorMessage } from "@/api/client";
import { useInboxMessages, useInboxSend } from "@/api/inbox";
import { cn } from "@/lib/cn";

import { Button } from "../ui/button";
import { ErrorState, Skeleton } from "../ui/states";

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function Conversation({ id, name, readOnly = false }: { id: number; name: string; readOnly?: boolean }) {
  const messages = useInboxMessages(id);
  const send = useInboxSend(id);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = messages.data?.length ?? 0;
  const client = useQueryClient();
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
    // Reading marks it read on the server: refresh the unread badges.
    if (count) void client.invalidateQueries({ queryKey: ["inbox-threads"] });
  }, [count, client]);
  const go = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(body, { onSuccess: () => setText("") });
  };
  return (
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_auto]">
      <div role="log" aria-label={`Messages with ${name}`} className="grid content-start gap-2 overflow-y-auto p-4">
        {messages.isPending && <Skeleton label="Loading messages" lines={4} />}
        {messages.isError && <ErrorState message="Messages could not be loaded." onRetry={() => void messages.refetch()} />}
        {messages.data?.length === 0 && <p className="text-center text-sm text-ad-muted">No messages yet. Say hello.</p>}
        {messages.data?.map((m) => {
          const mine = m.side === "admin";
          return (
            <div key={m.id} className={cn("grid max-w-[80%] gap-0.5", mine ? "justify-self-end text-right" : "justify-self-start")}>
              <span className="text-xs text-ad-muted">
                {m.author} · {when(m.created_at)}
              </span>
              <p className={cn("rounded-2xl px-3 py-2 text-left whitespace-pre-wrap", mine ? "bg-ad-green text-ad-on-fill" : "bg-ad-raised")}>{m.body}</p>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {readOnly ? (
        <p className="border-t border-ad-line p-3 text-sm text-ad-muted">This shop or rider is disabled, so the conversation is closed.</p>
      ) : (
        <form
          className="flex items-end gap-2 border-t border-ad-line p-3"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <label className="sr-only" htmlFor={`compose-${id}`}>
            Message {name}
          </label>
          <textarea
            id={`compose-${id}`}
            rows={1}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                go();
              }
            }}
            placeholder={`Message ${name}`}
            className="max-h-32 min-h-10 flex-1 resize-y rounded-lg border border-ad-line bg-ad-surface px-3 py-2"
          />
          <Button type="submit" aria-label="Send" disabled={!text.trim() || send.isPending}>
            <Send aria-hidden="true" className="size-4" />
          </Button>
          {send.isError && (
            <p role="alert" className="text-sm text-ad-red">
              {errorMessage(send.error, "Not sent. Try again.")}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
