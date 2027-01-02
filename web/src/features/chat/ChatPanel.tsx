"use client";

/**
 * L1: one conversation. Text only; links show as plain text, never
 * clickable. A fixed banner warns against paying outside the order's QR.
 */
import { useEffect, useRef, useState } from "react";

import {
  useBlockCustomer,
  useChatThread,
  useMarkChatRead,
  useReportChat,
  useSendMessage,
} from "@/api/chat";
import { errorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export const CHAT_BANNER = "Never pay outside the QR on your order page.";

export function ChatPanel({
  conversationId,
  side,
  title,
}: {
  conversationId: number;
  side: "customer" | "shop";
  title: string;
}) {
  const thread = useChatThread(conversationId);
  const send = useSendMessage(conversationId);
  const read = useMarkChatRead(conversationId);
  const report = useReportChat(conversationId);
  const block = useBlockCustomer(conversationId);
  const confirm = useConfirm();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = thread.messages.length;
  const readMutate = read.mutate;

  useEffect(() => {
    if (count) {
      end.current?.scrollIntoView?.({ block: "end" });
      readMutate();
    }
  }, [count, readMutate]);

  return (
    <section aria-label={`Chat with ${title}`} className="grid gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const answer = await confirm({
                title: "Report this chat?",
                body: "Our team will read this chat to check it.",
                confirmLabel: "Report",
                reasons: ["Harassment", "Scam or payment request", "Spam", "Other"],
              });
              if (answer.ok && answer.reason) report.mutate(answer.reason);
            }}
          >
            Report
          </Button>
          {side === "shop" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                const answer = await confirm({
                  title: "Block this customer?",
                  body: "They can't message your shop any more.",
                  confirmLabel: "Block",
                  danger: true,
                  reasons: ["Harassment", "Spam", "Other"],
                });
                if (answer.ok && answer.reason) block.mutate(answer.reason);
              }}
            >
              Block this customer
            </Button>
          )}
        </div>
      </div>
      <p role="note" className="rounded-control bg-warning-soft p-2 text-sm text-warning">
        {CHAT_BANNER}
      </p>
      {report.isSuccess && <p role="status">Reported. Thank you.</p>}
      <ol className="grid max-h-96 gap-2 overflow-y-auto" aria-live="polite">
        {thread.messages.map((message) => (
          <li
            key={message.id}
            className={cn(
              "max-w-[80%] rounded-card px-3 py-2",
              message.side === side ? "justify-self-end bg-brand-soft" : "justify-self-start bg-canvas",
            )}
          >
            <span className="block text-xs font-bold text-muted">{message.sender_name}</span>
            <span className="whitespace-pre-wrap break-words">{message.body}</span>
          </li>
        ))}
        <div ref={end} />
      </ol>
      {thread.blocked && side === "customer" ? (
        <p className="text-muted">This shop is not taking your messages.</p>
      ) : !thread.canWrite ? (
        <p className="text-muted">This chat is closed. You can still read it.</p>
      ) : (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const body = text.trim();
            if (!body) return;
            send.mutate(body, {
              onSuccess: (message) => {
                thread.added(message);
                setText("");
              },
            });
          }}
        >
          <Textarea
            aria-label="Message"
            rows={2}
            maxLength={1000}
            className="flex-1"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <Button type="submit" disabled={!text.trim() || send.isPending}>
            Send
          </Button>
        </form>
      )}
      {send.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(send.error, "Your message could not be sent.")}
        </p>
      )}
    </section>
  );
}
