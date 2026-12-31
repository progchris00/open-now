"use client";

/**
 * UI44-3 The rider and the customer about one order. The rider gets one-tap
 * quick replies first, and typing waits behind a tap ("Pull over to type"),
 * because riders are on the move. The customer types freely. The chat is
 * read-only once the order ends; the server closes it an hour later.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Keyboard, MessageCircle, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { api, ApiError, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

type Side = "rider" | "customer";
type Thread = components["schemas"]["RiderThread"];

export const QUICK_REPLIES = [
  "On my way",
  "I'm here",
  "About 5 minutes",
  "Can't find the place, please call",
  "Please come out to the road",
];

const POLL_MS = 5_000;

function path(side: Side) {
  return side === "rider" ? ("/api/rider/orders/{id}/chat" as const) : ("/api/orders/{id}/rider-chat" as const);
}

function readPath(side: Side) {
  return side === "rider" ? ("/api/rider/orders/{id}/chat/read" as const) : ("/api/orders/{id}/rider-chat/read" as const);
}

function useThread(side: Side, orderId: number) {
  return useQuery({
    queryKey: ["rider-chat", side, orderId],
    queryFn: () => unwrap(api.GET(path(side), { params: { path: { id: orderId } } })) as Promise<Thread>,
    refetchInterval: (query) => (query.state.error instanceof ApiError && query.state.error.status === 404 ? false : POLL_MS),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 3,
  });
}

const time = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/**
 * UI77: the thread itself (messages, quick replies, composer), shared by the
 * sheet on the Delivery screen and the full-screen chat from the inbox.
 * `fill` lets the messages take the height they're given.
 */
export function ChatBody({ side, orderId, fill = false }: { side: Side; orderId: number; fill?: boolean }) {
  const client = useQueryClient();
  const thread = useThread(side, orderId);
  const [typing, setTyping] = useState(side === "customer");
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const end = useRef<HTMLLIElement>(null);
  const read = useMutation({ mutationFn: () => unwrap(api.POST(readPath(side), { params: { path: { id: orderId } } })) });
  const send = useMutation({
    mutationFn: (body: string) => unwrap(api.POST(path(side), { params: { path: { id: orderId } }, body: { body } })),
    onSuccess: () => {
      setFailed(false);
      setText("");
      void client.invalidateQueries({ queryKey: ["rider-chat", side, orderId] });
    },
    onError: () => setFailed(true),
  });

  const unread = thread.data?.unread ?? 0;
  const count = thread.data?.messages.length ?? 0;
  // Reading the thread marks the other side's messages read.
  useEffect(() => {
    if (unread > 0 && !read.isPending) read.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread]);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [count]);

  // The server answers 404 once a chat has closed (or was never this rider's).
  const gone = thread.error instanceof ApiError && thread.error.status === 404;

  const open = thread.data?.open ?? true;
  const messages = thread.data?.messages ?? [];
  return (
    <>
      {thread.isPending ? (
        <p className="text-muted">Loading the chat…</p>
      ) : gone ? (
        <p className="rounded-control bg-canvas p-3 text-muted">This chat has closed.</p>
      ) : thread.isError ? (
        <p className="text-muted">The chat could not be loaded. It tries again in a few seconds.</p>
      ) : messages.length === 0 ? (
        <p className="text-muted">{side === "rider" ? "No messages yet. Tap a quick reply to send one." : "No messages yet."}</p>
      ) : (
        <ol aria-label="Messages" className={cn("grid content-start gap-2 overflow-y-auto", fill ? "min-h-0 flex-1" : "max-h-[45vh]")}>
          {messages.map((m) => {
            const mine = m.side === side;
            return (
              <li key={m.id} className={cn("grid max-w-[85%] gap-0.5", mine ? "justify-self-end text-right" : "justify-self-start")}>
                <span className={cn("rounded-card px-3.5 py-2 text-left", mine ? "bg-brand text-on-fill" : "bg-canvas text-ink")}>{m.body}</span>
                <time dateTime={m.created_at} className="text-xs text-muted">
                  {time(m.created_at)}
                </time>
              </li>
            );
          })}
          <li ref={end} aria-hidden="true" />
        </ol>
      )}

      {gone ? null : !open ? (
        <p className="rounded-control bg-canvas p-3 text-muted">This chat closed when the order ended.</p>
      ) : (
        <>
          {side === "rider" && (
            <div role="group" aria-label="Quick replies" className="flex flex-wrap gap-2">
              {QUICK_REPLIES.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  disabled={send.isPending}
                  onClick={() => send.mutate(reply)}
                  className="min-h-12 rounded-full border border-line bg-surface px-4 font-semibold text-ink hover:bg-canvas disabled:opacity-60"
                >
                  {reply}
                </button>
              ))}
            </div>
          )}
          {!typing ? (
            <Button variant="secondary" onClick={() => setTyping(true)} className="justify-self-start">
              <Keyboard aria-hidden="true" className="size-5" />
              Type a message
            </Button>
          ) : (
            <form
              className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (text.trim()) send.mutate(text.trim());
              }}
            >
              <label className="sr-only" htmlFor={`rider-chat-${side}`}>
                Message
              </label>
              <textarea
                id={`rider-chat-${side}`}
                value={text}
                maxLength={500}
                rows={2}
                autoFocus={side === "rider"}
                placeholder={side === "rider" ? "Pull over to type" : "Write to your rider"}
                onChange={(event) => setText(event.target.value)}
                className="min-h-12 w-full resize-none rounded-control border border-field bg-surface px-3 py-2.5 text-ink"
              />
              <Button type="submit" disabled={send.isPending || !text.trim()} aria-label="Send" className="min-h-12">
                <Send aria-hidden="true" className="size-5" />
              </Button>
            </form>
          )}
          {failed && (
            <p role="alert" className="text-sm font-semibold text-danger">
              Not sent. Tap Send to try again.
            </p>
          )}
        </>
      )}
    </>
  );
}

function ChatSheet({ side, orderId, name, onClose }: { side: Side; orderId: number; name: string; onClose: () => void }) {
  return (
    <Dialog title={`Chat with ${name}`} onClose={onClose} className="grid gap-3">
      <ChatBody side={side} orderId={orderId} />
    </Dialog>
  );
}

/** The button that opens the chat, with the other side's unread count. */
export function MessageButton({
  side,
  orderId,
  name,
  unread,
  className,
}: {
  side: Side;
  orderId: number;
  name: string;
  unread: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const label = side === "rider" ? `Message ${name}` : "Message your rider";
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={unread > 0 ? `${label}, ${unread} unread` : label}
        onClick={() => setOpen(true)}
        className={cn(
          "relative inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line bg-surface px-5 font-bold text-ink hover:bg-canvas",
          className,
        )}
      >
        <MessageCircle aria-hidden="true" className="size-5" />
        {label}
        {unread > 0 && (
          <span aria-hidden="true" className="ml-1 inline-grid min-w-6 place-content-center rounded-full bg-brand px-1.5 text-sm leading-6 font-bold text-on-fill">
            {unread}
          </span>
        )}
      </button>
      {open && <ChatSheet side={side} orderId={orderId} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}
