"use client";

/**
 * UI56: what a person sees when an admin has disabled their account: a
 * locked modal over the page with the admin's reason. Riders and merchants
 * see it in their app (they can sign out); a disabled customer sees it at
 * sign-in (they can go back and use another number).
 */
import { LockKeyhole, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import { useSignOut } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { type InboxMessage, useOwnSupport } from "@/api/inbox";
import { Textarea } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

/** UI57: customer service, the one thing a locked account can still use. */
export type LockedSupport = {
  messages: InboxMessage[];
  send: (body: string) => void;
  sending: boolean;
  /** Why the chat can't be used (an expired sign-in link, a failed send). */
  error: string;
};

type LockedScreenProps = {
  reason: string;
  support?: LockedSupport;
  /** In the app: sign out. */
  onSignOut?: () => void;
  /** At sign-in: back to the number field. */
  onClose?: () => void;
};

export function LockedScreen({ reason, support, onSignOut, onClose }: LockedScreenProps) {
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
    if (!onClose) return;
    const close = onClose;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const why = reason.trim();
  return (
    <div data-locked="" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/55 p-4 backdrop-blur-sm">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="my-auto grid w-full max-w-lg gap-5 rounded-card border border-line bg-surface p-6 text-ink shadow-raised sm:p-8"
      >
        <span className="grid size-14 place-items-center rounded-full bg-danger-soft text-danger">
          <LockKeyhole aria-hidden="true" className="size-7" />
        </span>
        <div className="grid gap-2">
          <h2 id={titleId} ref={title} tabIndex={-1} className="text-2xl leading-tight font-bold outline-none">
            Your account has been disabled
          </h2>
          <p className="text-muted">You can&rsquo;t use Openow with this account right now.</p>
        </div>
        <div className="grid gap-1 rounded-control border-l-4 border-danger bg-danger-soft/60 px-4 py-3">
          <p className="text-sm font-semibold text-danger">Reason from Openow</p>
          <p className="break-words">{why || "No reason was given."}</p>
        </div>
        {support ? (
          <SupportPanel support={support} />
        ) : (
          <p className="text-sm text-muted">If you think this is a mistake, contact Openow and give them your mobile number.</p>
        )}
        <div className="grid gap-2">
          {onSignOut && (
            <Button variant="dark" size="lg" onClick={onSignOut}>
              Sign out
            </Button>
          )}
          {onClose && (
            <Button variant="secondary" size="lg" onClick={onClose}>
              Use another number
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** In the rider and merchant apps: the locked screen with their own support
 * thread, and Sign out ends the session. */
export function SignedInLock({ reason, as }: { reason: string; as: "rider" | "shop" }) {
  const signOut = useSignOut();
  const router = useRouter();
  const { chat, send } = useOwnSupport(as);
  return (
    <LockedScreen
      reason={reason}
      support={{
        messages: chat.data?.messages ?? [],
        send: (body) => send.mutate(body),
        sending: send.isPending,
        error: send.error
          ? errorMessage(send.error, "The message could not be sent.")
          : chat.isError
            ? errorMessage(chat.error, "Customer service could not be loaded.")
            : "",
      }}
      onSignOut={() => signOut.mutate(undefined, { onSuccess: () => router.replace("/sign-in") })}
    />
  );
}

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
}

export function SupportPanel({ support, note = "The only thing you can still use. Openow replies here." }: { support: LockedSupport; note?: string }) {
  const [text, setText] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  const count = support.messages.length;

  useEffect(() => {
    const list = log.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [count]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if (!body || support.sending) return;
    support.send(body);
    setText("");
  };

  return (
    <section aria-labelledby={`${fieldId}-title`} className="grid gap-3 border-t border-line pt-4">
      <div className="grid gap-0.5">
        <h3 id={`${fieldId}-title`} className="font-bold">
          Customer service
        </h3>
        <p className="text-sm text-muted">{note}</p>
      </div>
      <div
        ref={log}
        role="log"
        aria-label="Conversation with customer service"
        aria-live="polite"
        tabIndex={0}
        className="max-h-56 min-h-20 overflow-y-auto rounded-control bg-canvas p-3"
      >
        {count === 0 && <p className="text-sm text-muted">No messages yet. Ask Openow about your account.</p>}
        <ol className="grid content-start gap-2">
          {support.messages.map((message) => {
            const mine = message.side === "party";
            return (
              <li key={message.id} className={mine ? "grid justify-items-end" : "grid justify-items-start"}>
                <p
                  className={
                    mine
                      ? "max-w-[85%] rounded-2xl rounded-br-md bg-brand px-3 py-2 break-words text-on-fill"
                      : "max-w-[85%] rounded-2xl rounded-bl-md border border-line bg-surface px-3 py-2 break-words"
                  }
                >
                  {message.body}
                </p>
                <span className="mt-0.5 text-xs text-muted">
                  {mine ? "You" : message.author} at {time(message.created_at)}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      {support.error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {support.error}
        </p>
      )}
      <form onSubmit={submit} className="flex items-end gap-2">
        <label htmlFor={fieldId} className="sr-only">
          Message customer service
        </label>
        <Textarea
          id={fieldId}
          rows={2}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) submit(event);
          }}
          placeholder="Write to Openow"
          className="min-h-12 flex-1 resize-none"
        />
        <Button type="submit" disabled={support.sending || !text.trim()} aria-label="Send" className="min-h-12 shrink-0">
          <Send aria-hidden="true" className="size-5" />
        </Button>
      </form>
    </section>
  );
}
