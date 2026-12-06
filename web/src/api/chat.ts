/** L1: customer-shop chat. Live updates by polling behind useChatThread, so a
 * WebSocket can replace it later without changing screens. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type ChatMessage = components["schemas"]["Message"];
export type Conversation = components["schemas"]["Conversation"];

export const FAST_MS = 3_000;
export const IDLE_MS = 15_000;
const IDLE_AFTER_MS = 60_000;

/** Polls every 3 s while visible and active, 15 s when idle, only new ones. */
export function useChatThread(conversationId: number | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [meta, setMeta] = useState<{ canWrite: boolean; blocked: boolean }>({
    canWrite: true,
    blocked: false,
  });
  const lastId = useRef(0);
  const lastActivity = useRef(0);

  useEffect(() => {
    if (conversationId === null) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    lastId.current = 0;
    lastActivity.current = Date.now();

    const tick = async () => {
      if (stopped) return;
      if (typeof document === "undefined" || document.visibilityState !== "hidden") {
        try {
          const data = await unwrap(
            api.GET("/api/chat/conversations/{id}/messages", {
              params: {
                path: { id: conversationId },
                query: lastId.current ? { after: lastId.current } : {},
              },
            }),
          );
          if (stopped) return;
          if (data.messages.length) {
            lastId.current = data.messages[data.messages.length - 1].id;
            lastActivity.current = Date.now();
            setMessages((old) => [...old, ...data.messages.filter((m) => !old.some((o) => o.id === m.id))]);
          }
          setMeta({ canWrite: data.can_write, blocked: data.blocked });
        } catch {
          // Keep polling; a later tick can succeed.
        }
      }
      const idle = Date.now() - lastActivity.current > IDLE_AFTER_MS;
      timer = setTimeout(tick, idle ? IDLE_MS : FAST_MS);
    };
    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [conversationId]);

  const added = (message: ChatMessage) => {
    lastActivity.current = Date.now();
    setMessages((old) => (old.some((m) => m.id === message.id) ? old : [...old, message]));
  };
  return { messages, ...meta, added };
}

export function useOpenChat() {
  return useMutation({
    mutationFn: (body: { shop_id: number; order_id?: number }) =>
      unwrap(api.POST("/api/chat/conversations", { body })),
  });
}

export function useSendMessage(conversationId: number) {
  return useMutation({
    mutationFn: (body: string) =>
      unwrap(
        api.POST("/api/chat/conversations/{id}/messages", {
          params: { path: { id: conversationId } },
          body: { body },
        }),
      ),
  });
}

export function useMarkChatRead(conversationId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(api.POST("/api/chat/conversations/{id}/read", { params: { path: { id: conversationId } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["chats"] }),
  });
}

export function useReportChat(conversationId: number) {
  return useMutation({
    mutationFn: (reason: string) =>
      unwrap(
        api.POST("/api/chat/conversations/{id}/report", {
          params: { path: { id: conversationId } },
          body: { reason },
        }),
      ),
  });
}

export function useBlockCustomer(conversationId: number) {
  return useMutation({
    mutationFn: (reason: string) =>
      unwrap(
        api.POST("/api/merchant/chat/{id}/block", {
          params: { path: { id: conversationId } },
          body: { reason },
        }),
      ),
  });
}

export function useShopInbox() {
  return useQuery({
    queryKey: ["chats", "shop"],
    queryFn: () => unwrap(api.GET("/api/merchant/chat")),
    refetchInterval: IDLE_MS,
  });
}

export function useMyChats() {
  return useQuery({
    queryKey: ["chats", "mine"],
    queryFn: () => unwrap(api.GET("/api/chat/conversations")),
  });
}
