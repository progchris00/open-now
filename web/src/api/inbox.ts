/**
 * UI16-5: messages between Openow admins and a shop or rider. The apps check
 * every 15 seconds while open (instant updates come in a later round).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { compressImage } from "@/lib/compress-image";
import { useLiveInterval } from "@/lib/live";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type InboxThread = components["schemas"]["SupportThread"];
export type InboxMessage = components["schemas"]["SupportMessage"];
const EVERY = 15_000;

/** UI18-3: what the composer sends: text, a photo, or both. */
export type Outgoing = string | { body: string; photo?: File | null };

async function payload(out: Outgoing) {
  const { body, photo } = typeof out === "string" ? { body: out, photo: null } : out;
  if (!photo) return { body: { body }, bodySerializer: undefined };
  const file = await compressImage(photo, "document");
  return {
    body: { body, photo: file as unknown as string },
    bodySerializer: (b?: { body?: string; photo?: string }) => {
      const form = new FormData();
      form.append("body", b?.body ?? "");
      form.append("photo", b?.photo as unknown as Blob);
      return form;
    },
  };
}

export function useInboxThreads() {
  const every = useLiveInterval(EVERY);
  return useQuery({ queryKey: ["inbox-threads"], queryFn: () => unwrap(api.GET("/api/admin/inbox/threads")), refetchInterval: every });
}

export function useInboxThreadFor(party: { shop?: number; rider?: number }, enabled = true) {
  return useQuery({
    queryKey: ["inbox-thread-for", party],
    queryFn: () => unwrap(api.GET("/api/admin/inbox/threads/for", { params: { query: party } })),
    enabled,
  });
}

export function useInboxMessages(id: number | null) {
  const every = useLiveInterval(EVERY);
  return useQuery({
    queryKey: ["inbox-messages", id],
    queryFn: () => unwrap(api.GET("/api/admin/inbox/threads/{id}/messages", { params: { path: { id: id! } } })),
    enabled: id !== null,
    refetchInterval: every,
  });
}

export function useInboxSend(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (out: Outgoing) => unwrap(api.POST("/api/admin/inbox/threads/{id}/messages", { params: { path: { id } }, ...(await payload(out)) })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["inbox-messages", id] });
      void client.invalidateQueries({ queryKey: ["inbox-threads"] });
    },
  });
}

export function useSupportChat() {
  const every = useLiveInterval(EVERY);
  return useQuery({ queryKey: ["support-chat"], queryFn: () => unwrap(api.GET("/api/support-chat")), refetchInterval: every });
}

export function useSupportSend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (out: Outgoing) => unwrap(api.POST("/api/support-chat", await payload(out))),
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
  const every = useLiveInterval(EVERY);
  return useQuery({ queryKey: ["support-chat-unread"], queryFn: () => unwrap(api.GET("/api/support-chat/unread")), refetchInterval: every, enabled });
}

/** UI57 / UI58: the own support thread from the locked or paused notice (a
 * paused customer leaves `as` out). */
export function useOwnSupport(as?: "rider" | "shop") {
  const client = useQueryClient();
  const every = useLiveInterval(EVERY);
  const chat = useQuery({
    queryKey: ["support-chat", as],
    queryFn: () => unwrap(api.GET("/api/support-chat", { params: { query: as ? { as } : {} } })),
    refetchInterval: every,
  });
  const send = useMutation({
    mutationFn: (body: string) => unwrap(api.POST("/api/support-chat", { params: { query: as ? { as } : {} }, body: { body } })),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["support-chat", as] }),
  });
  return { chat, send };
}

/** UI57: a disabled customer's customer-service thread (not signed in: the token from sign-in). */
export function useLockedSupport(token: string | null) {
  const client = useQueryClient();
  const every = useLiveInterval(EVERY);
  const chat = useQuery({
    queryKey: ["locked-support", token],
    queryFn: () => unwrap(api.GET("/api/auth/locked-support", { params: { query: { token: token ?? "" } } })),
    enabled: Boolean(token),
    refetchInterval: every,
    retry: false,
  });
  const send = useMutation({
    mutationFn: (body: string) => unwrap(api.POST("/api/auth/locked-support", { body: { token: token ?? "", body } })),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["locked-support", token] }),
  });
  return { chat, send };
}
