import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { useLiveInterval } from "@/lib/live";

export type RiderChatRow = components["schemas"]["RiderChatRow"];

/** UI77: the rider's inbox; refreshes every 15 s while the page is visible. */
export function useRiderChats(enabled = true) {
  const every = useLiveInterval(15_000);
  return useQuery({ queryKey: ["rider-chats"], queryFn: () => unwrap(api.GET("/api/rider/chats")), refetchInterval: every, enabled });
}

/** Unread across Openow support and every customer chat (the Messages dot). */
export function useRiderChatsUnread(enabled = true) {
  const chats = useRiderChats(enabled);
  return (chats.data ?? []).reduce((sum, row) => sum + row.unread, 0);
}
