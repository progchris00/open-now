"use client";

/**
 * UI16-5: "Openow support" in the merchant and rider apps: messages from
 * Openow's team and your replies. Checks for new messages every 15 seconds.
 */
import { useEffect, useRef, useState } from "react";

import { AttachButton, PhotoPreview } from "@/components/chat/PhotoAttach";

import { errorMessage } from "@/api/client";
import { useSupportChat, useSupportSend } from "@/api/inbox";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { APP_TONE, ChatBubbles } from "@/components/chat/ChatBubbles";
import { TypingLine, useSendTyping } from "@/components/chat/typing";

export function SupportChat() {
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
  if (chat.isError) return <ErrorState message="Openow support could not be loaded." onRetry={() => void chat.refetch()} />;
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
        <h1 className="text-2xl font-bold">Openow support</h1>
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
