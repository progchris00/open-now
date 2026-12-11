"use client";

/**
 * UI16-5: "Openow support" in the merchant and rider apps: messages from
 * Openow's team and your replies. Checks for new messages every 15 seconds.
 */
import { useEffect, useRef, useState } from "react";

import { errorMessage } from "@/api/client";
import { useSupportChat, useSupportSend } from "@/api/inbox";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function SupportChat() {
  const chat = useSupportChat();
  const send = useSupportSend();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = chat.data?.messages.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [count]);
  if (chat.isPending) return <LoadingState />;
  if (chat.isError) return <ErrorState message="Openow support could not be loaded." onRetry={() => void chat.refetch()} />;
  const go = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(body, { onSuccess: () => setText("") });
  };
  return (
    <Card className="mx-auto grid w-full max-w-2xl gap-3">
      <div>
        <h1 className="text-2xl font-bold">Openow support</h1>
        <p className="text-muted">Messages from Openow&apos;s team. Reply here any time.</p>
      </div>
      <div role="log" aria-label="Messages with Openow" className="grid max-h-[60vh] min-h-48 content-start gap-2 overflow-y-auto rounded-control bg-canvas p-3">
        {chat.data.messages.length === 0 && <p className="text-center text-sm text-muted">No messages yet. Ask Openow anything.</p>}
        {chat.data.messages.map((m) => {
          const mine = m.side === "party";
          return (
            <div key={m.id} className={cn("grid max-w-[85%] gap-0.5", mine ? "justify-self-end text-right" : "justify-self-start")}>
              <span className="text-xs text-muted">
                {m.author} · {when(m.created_at)}
              </span>
              <p className={cn("rounded-2xl px-3 py-2 text-left whitespace-pre-wrap", mine ? "bg-brand text-white" : "bg-surface")}>{m.body}</p>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {chat.data.read_only ? (
        <p className="text-sm text-muted">Your account is disabled, so you can&apos;t reply here. Call Openow if you need help.</p>
      ) : (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <label className="sr-only" htmlFor="support-compose">
            Message Openow
          </label>
          <textarea
            id="support-compose"
            rows={2}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-h-11 flex-1 rounded-control border border-field bg-surface px-3 py-2"
            placeholder="Write to Openow"
          />
          <Button type="submit" disabled={!text.trim() || send.isPending}>
            Send
          </Button>
        </form>
      )}
      {send.isError && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage(send.error, "Not sent. Try again.")}
        </p>
      )}
    </Card>
  );
}
