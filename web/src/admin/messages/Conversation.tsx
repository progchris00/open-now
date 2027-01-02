"use client";

/**
 * UI16-5: one conversation with a shop or rider, like a messenger. Openow's
 * messages on the right, theirs on the left; Enter sends, Shift+Enter makes
 * a new line. Checks for new messages every 15 seconds.
 */
import { useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AttachButton, PhotoPreview } from "@/components/chat/PhotoAttach";

import { errorMessage } from "@/api/client";
import { useInboxMessages, useInboxSend } from "@/api/inbox";
import { ADMIN_TONE, ChatBubbles } from "@/components/chat/ChatBubbles";
import { TypingLine, useSendTyping } from "@/components/chat/typing";

import { ErrorState, Skeleton } from "../ui/states";
import { useCan } from "../shell/useRole";


export function Conversation({ id, name, readOnly: asked = false, seenAt = null }: { id: number; name: string; readOnly?: boolean; seenAt?: string | null }) {
  // UI33-1: a role without messages reads conversations but can't reply.
  const readOnly = !useCan("messages") || asked;
  const messages = useInboxMessages(id);
  const send = useInboxSend(id);
  const [text, setText] = useState("");
  const typing = useSendTyping(id);
  // UI18-3: one photo per message, optional.
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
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
    <div className="grid h-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto]">
      <div role="log" aria-label={`Messages with ${name}`} className="grid content-start gap-1 overflow-y-auto p-4">
        {messages.isPending && <Skeleton label="Loading messages" lines={4} />}
        {messages.isError && <ErrorState message="Messages could not be loaded." onRetry={() => void messages.refetch()} />}
        {messages.data?.length === 0 && <p className="text-center text-sm text-ad-muted">Say hi to {name}.</p>}
        {messages.data && <ChatBubbles messages={messages.data} mySide="admin" seenAt={seenAt} tone={ADMIN_TONE} />}
        <TypingLine channel={`thread:${id}`} who={name} className="text-xs text-ad-muted italic" />
        <div ref={end} />
      </div>
      {readOnly ? (
        <p className="border-t border-ad-line p-3 text-sm text-ad-muted">This shop or rider is disabled, so the conversation is closed.</p>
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
          className="flex items-end gap-2 border-t border-ad-line p-3"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <AttachButton
            className="text-ad-green hover:bg-ad-green-soft"
            disabled={send.isPending}
            onPick={(file) => {
              setPhoto(file);
              setPhotoError(null);
            }}
            onError={setPhotoError}
          />
          <label className="sr-only" htmlFor={`compose-${id}`}>
            Message {name}
          </label>
          <textarea
            id={`compose-${id}`}
            rows={1}
            maxLength={1000}
            value={text}
            onChange={(e) => {
              if (e.target.value.trim()) typing(!text.trim());
              setText(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                go();
              }
            }}
            placeholder="Aa"
            className="max-h-32 min-h-10 w-full min-w-0 flex-1 resize-none rounded-[20px] border border-ad-line bg-ad-raised px-4 py-2"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={(!text.trim() && !photo) || send.isPending}
            className="grid size-10 shrink-0 place-items-center rounded-full text-ad-green hover:bg-ad-green-soft disabled:opacity-40"
          >
            <Send aria-hidden="true" className="size-5" />
          </button>
          {send.isError && (
            <p role="alert" className="text-sm text-ad-red">
              {errorMessage(send.error, "Not sent. Try again.")}
            </p>
          )}
        </form>
        </div>
      )}
    </div>
  );
}
