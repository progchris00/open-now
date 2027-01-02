"use client";

/**
 * UI16-5 / UI60: "Customer service" (was Help desk) in the merchant and rider apps: messages from
 * Openow's team and your replies. Checks for new messages every 15 seconds.
 */
import { ArrowDown, ArrowLeft, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { AttachButton, PhotoPreview } from "@/components/chat/PhotoAttach";

import { errorMessage } from "@/api/client";
import { useSupportChat, useSupportSend } from "@/api/inbox";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { APP_TONE, ChatBubbles } from "@/components/chat/ChatBubbles";
import { TypingLine, useSendTyping } from "@/components/chat/typing";

/** UI39-3: riders get the messenger layout; shops keep the card. */
export function SupportChat({
  variant = "card",
  draft = "",
  back,
  backLabel = "Back to Customer service",
}: {
  variant?: "card" | "messenger";
  draft?: string;
  back?: string;
  backLabel?: string;
}) {
  return variant === "messenger" ? <MessengerChat draft={draft} back={back} backLabel={backLabel} /> : <CardChat />;
}

function CardChat() {
  const chat = useSupportChat();
  const send = useSupportSend();
  const [text, setText] = useState("");
  const typing = useSendTyping("support");
  // UI18-3: one photo per message, optional.
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const count = chat.data?.messages.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [count]);
  if (chat.isPending) return <LoadingState />;
  if (chat.isError) return <ErrorState message="Customer service could not be loaded." onRetry={() => void chat.refetch()} />;
  const go = () => {
    const body = text.trim();
    if ((!body && !photo) || send.isPending) return;
    send.mutate(
      { body, photo },
      {
        onSuccess: () => {
          setText("");
          setPhoto(null);
        },
      },
    );
  };
  return (
    <Card className="mx-auto grid w-full max-w-2xl gap-3">
      <div>
        <h1 className="text-2xl font-bold">Customer service</h1>
        <p className="text-muted">Messages from Openow&apos;s team. Reply here any time.</p>
      </div>
      <div role="log" aria-label="Messages with Openow" className="grid max-h-[60vh] min-h-48 content-start gap-1 overflow-y-auto rounded-control bg-canvas p-3">
        {chat.data.messages.length === 0 && <p className="text-center text-sm text-muted">No messages yet. Ask Openow anything.</p>}
        <ChatBubbles messages={chat.data.messages} mySide="party" seenAt={chat.data.admin_read_at} tone={APP_TONE} />
        <TypingLine channel="support" who="Openow" className="text-xs text-muted italic" />
        <div ref={end} />
      </div>
      {chat.data.read_only ? (
        <p className="text-sm text-muted">Your account is disabled, so you can&apos;t reply here. Call Openow if you need help.</p>
      ) : (
        <div className="grid gap-2">
          {(photo || photoError) && (
            <div className="flex items-center gap-3 px-3 pt-2">
              {photo && <PhotoPreview file={photo} onRemove={() => setPhoto(null)} />}
              {photoError && (
                <p role="alert" className="text-sm text-red-700">
                  {photoError}
                </p>
              )}
            </div>
          )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <AttachButton
            className="text-brand hover:bg-canvas"
            disabled={send.isPending}
            onPick={(file) => {
              setPhoto(file);
              setPhotoError(null);
            }}
            onError={setPhotoError}
          />
          <label className="sr-only" htmlFor="support-compose">
            Message Openow
          </label>
          <textarea
            id="support-compose"
            rows={2}
            maxLength={1000}
            value={text}
            onChange={(e) => {
              if (e.target.value.trim()) typing(!text.trim());
              setText(e.target.value);
            }}
            className="min-h-11 flex-1 rounded-control border border-field bg-surface px-3 py-2"
            placeholder="Write to Openow"
          />
          <Button type="submit" disabled={(!text.trim() && !photo) || send.isPending}>
            Send
          </Button>
        </form>
        </div>
      )}
      {send.isError && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage(send.error, "Not sent. Try again.")}
        </p>
      )}
    </Card>
  );
}

const QUICK = ["I'm on my way", "I can't find the customer", "Cash problem", "App problem", "Shop is closed"];

/**
 * UI39-3: Customer service as a messenger. A chat header, the messages filling
 * the screen with a "New messages" line at the first unread, a composer
 * pinned to the bottom (auto-growing, quick replies that only fill the box),
 * "Jump to latest" when scrolled up, and "Not sent. Tap to retry".
 */
function MessengerChat({ draft = "", back, backLabel }: { draft?: string; back?: string; backLabel: string }) {
  const chat = useSupportChat();
  const send = useSupportSend();
  // UI61: a topic from the help centre starts the message; never sent for them.
  const [text, setText] = useState(draft);
  const typing = useSendTyping("support");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [seenCount, setSeenCount] = useState(0);
  // The "New messages" line is fixed at first load, not moved by polling.
  const [lastRead, setLastRead] = useState<string | null | undefined>(undefined);
  const count = chat.data?.messages.length ?? 0;
  if (chat.data && lastRead === undefined) setLastRead(chat.data.last_read_at ?? null);

  const toBottom = (smooth = false) => {
    const el = log.current;
    if (el) el.scrollTo?.({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => {
    if (atBottom) toBottom();
    // Only when new messages arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  if (chat.isPending) return <LoadingState />;
  if (chat.isError) return <ErrorState message="Customer service could not be loaded." onRetry={() => void chat.refetch()} />;

  const messages = chat.data.messages;
  const firstNew = lastRead ? messages.findIndex((m) => m.side === "admin" && new Date(m.created_at) > new Date(lastRead)) : -1;
  const before = firstNew > 0 ? messages.slice(0, firstNew) : firstNew === 0 ? [] : messages;
  const after = firstNew >= 0 ? messages.slice(firstNew) : [];
  const lastMine = [...messages].reverse().find((m) => m.side === "party");
  const seenIn = (part: typeof messages) => (lastMine && part.includes(lastMine) ? chat.data.admin_read_at : null);
  const unseen = Math.max(0, count - seenCount);

  const go = () => {
    const body = text.trim();
    if ((!body && !photo) || send.isPending) return;
    send.mutate(
      { body, photo },
      {
        onSuccess: () => {
          setText("");
          setPhoto(null);
          setAtBottom(true);
        },
      },
    );
  };

  return (
    <section className="mx-auto flex h-[calc(100dvh-12rem)] min-h-[26rem] w-full max-w-2xl flex-col overflow-hidden rounded-card border border-line bg-surface shadow-raised xl:h-[calc(100dvh-9rem)]">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        {back && (
          <Link href={back} className="-ml-2 grid size-10 shrink-0 place-items-center rounded-control hover:bg-canvas">
            <ArrowLeft aria-hidden="true" className="size-5" />
            <span className="sr-only">{backLabel}</span>
          </Link>
        )}
        <span className="relative shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-mark-light.png" alt="" width={40} height={40} className="size-10 rounded-full bg-brand-soft object-contain p-1.5" />
          <span aria-hidden="true" className="absolute right-0 bottom-0 size-3 rounded-full bg-brand ring-2 ring-surface" />
        </span>
        <div className="grid min-w-0">
          <h1 className="text-base leading-tight font-semibold">Customer service</h1>
          <p className="text-xs text-muted">Usually replies within minutes</p>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={log}
          role="log"
          aria-label="Messages with Openow"
          aria-live="polite"
          onScroll={(event) => {
            const el = event.currentTarget;
            const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            // Leaving the bottom: count what's already on screen as seen.
            if (atBottom && !bottom) setSeenCount(count);
            setAtBottom(bottom);
          }}
          className="grid h-full content-start gap-1 overflow-y-auto bg-canvas/60 px-3 py-4"
        >
          {messages.length === 0 && (
            <div className="grid justify-items-center gap-1 py-10 text-center">
              <p className="font-semibold">Say hello to Openow</p>
              <p className="text-sm text-muted">Ask anything about deliveries, cash or your account.</p>
            </div>
          )}
          <ChatBubbles messages={before} mySide="party" seenAt={seenIn(before)} tone={APP_TONE} />
          {after.length > 0 && (
            <>
              <p className="my-2 flex items-center gap-3 text-xs font-semibold text-brand">
                <span aria-hidden="true" className="h-px flex-1 bg-brand/30" />
                New messages
                <span aria-hidden="true" className="h-px flex-1 bg-brand/30" />
              </p>
              <ChatBubbles messages={after} mySide="party" seenAt={seenIn(after)} tone={APP_TONE} />
            </>
          )}
          <TypingLine channel="support" who="Openow" variant="bubble" />
        </div>
        {!atBottom && (
          <button
            type="button"
            aria-label={unseen ? `Jump to latest, ${unseen} new` : "Jump to latest"}
            onClick={() => toBottom(true)}
            className="absolute right-4 bottom-3 inline-flex min-h-10 items-center gap-1 rounded-full bg-surface px-3 text-sm font-semibold text-brand shadow-overlay ring-1 ring-line"
          >
            <ArrowDown aria-hidden="true" className="size-4" />
            {unseen > 0 && <span>{unseen}</span>}
          </button>
        )}
      </div>

      {chat.data.read_only ? (
        <p className="border-t border-line p-4 text-sm text-muted">Your account is disabled, so you can&apos;t reply here. Call Openow if you need help.</p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 border-t border-line bg-surface p-3">
          <div className="flex flex-wrap gap-2" aria-label="Quick replies" role="group">
            {QUICK.map((reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => setText(reply)}
                className="min-h-8 shrink-0 rounded-full border border-line bg-canvas px-3 text-xs font-semibold whitespace-nowrap text-ink hover:border-brand"
              >
                {reply}
              </button>
            ))}
          </div>
          {(photo || photoError) && (
            <div className="flex items-center gap-3">
              {photo && <PhotoPreview file={photo} onRemove={() => setPhoto(null)} />}
              {photoError && (
                <p role="alert" className="text-sm text-danger">
                  {photoError}
                </p>
              )}
            </div>
          )}
          {send.isError && (
            <button type="button" onClick={go} className="justify-self-end text-xs font-semibold text-danger underline underline-offset-2">
              Not sent. Tap to retry
            </button>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              go();
            }}
          >
            <AttachButton
              className="text-brand hover:bg-canvas"
              disabled={send.isPending}
              onPick={(file) => {
                setPhoto(file);
                setPhotoError(null);
              }}
              onError={setPhotoError}
            />
            <label className="sr-only" htmlFor="support-compose">
              Message Openow
            </label>
            <textarea
              id="support-compose"
              rows={Math.min(5, Math.max(1, text.split("\n").length))}
              maxLength={1000}
              value={text}
              onChange={(e) => {
                if (e.target.value.trim()) typing(!text.trim());
                setText(e.target.value);
              }}
              className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-field bg-canvas px-4 py-2.5 leading-snug focus:border-brand focus:bg-surface"
              placeholder="Message"
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={(!text.trim() && !photo) || send.isPending}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-on-fill disabled:opacity-40"
            >
              <SendHorizontal aria-hidden="true" className="size-5" />
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
