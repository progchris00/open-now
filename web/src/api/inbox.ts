/**
 * UI16-5: messages between Openow admins and a shop or rider. The apps check
 * every 15 seconds while open (instant updates come in a later round).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type InboxThread = components["schemas"]["SupportThread"];
export type InboxMessage = components["schemas"]["SupportMessage"];
const EVERY = 15_000;

export function useInboxThreads() {
  return useQuery({ queryKey: ["inbox-threads"], queryFn: () => unwrap(api.GET("/api/admin/inbox/threads")), refetchInterval: EVERY });
}

export function useInboxThreadFor(party: { shop?: number; rider?: number }, enabled = true) {
  return useQuery({
    queryKey: ["inbox-thread-for", party],
    queryFn: () => unwrap(api.GET("/api/admin/inbox/threads/for", { params: { query: party } })),
    enabled,
  });
}

export function useInboxMessages(id: number | null) {
  return useQuery({
    queryKey: ["inbox-messages", id],
    queryFn: () => unwrap(api.GET("/api/admin/inbox/threads/{id}/messages", { params: { path: { id: id! } } })),
    enabled: id !== null,
    refetchInterval: EVERY,
  });
}

export function useInboxSend(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => unwrap(api.POST("/api/admin/inbox/threads/{id}/messages", { params: { path: { id } }, body: { body } })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["inbox-messages", id] });
      void client.invalidateQueries({ queryKey: ["inbox-threads"] });
    },
  });
}

export function useSupportChat() {
  return useQuery({ queryKey: ["support-chat"], queryFn: () => unwrap(api.GET("/api/support-chat")), refetchInterval: EVERY });
}

export function useSupportSend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => unwrap(api.POST("/api/support-chat", { body: { body } })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["support-chat"] });
      void client.invalidateQueries({ queryKey: ["support-chat-unread"] });
    },
  });
}

/** UI16-4: send one message to a shop or rider (opens their thread first). */
export async function sendToParty(party: { shop?: number; rider?: number }, body: string) {
  const thread = await unwrap(api.GET("/api/admin/inbox/threads/for", { params: { query: party } }));
  return unwrap(api.POST("/api/admin/inbox/threads/{id}/messages", { params: { path: { id: thread.id } }, body: { body } }));
}

/** UI18-2: the shop's or rider's unread messages from Openow (top-bar badge). */
export function useSupportUnread(enabled: boolean) {
  return useQuery({ queryKey: ["support-chat-unread"], queryFn: () => unwrap(api.GET("/api/support-chat/unread")), refetchInterval: EVERY, enabled });
}
