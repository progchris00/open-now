/** N1: the signed-in person's notifications. */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type AppNotification = components["schemas"]["Notification"];

export function useUnreadCount(enabled: boolean, intervalMs = 15_000) {
  return useQuery({
    queryKey: ["notifications-unread"],
    queryFn: () => unwrap(api.GET("/api/notifications/unread-count")),
    enabled,
    refetchInterval: intervalMs,
  });
}

export type NotificationGroup = "offers" | "orders" | "money" | "support" | "account";
/** UI39-2: server-side filters, so paging stays right. */
export type NotificationFilter = { unread?: boolean; group?: NotificationGroup };

export function useNotifications(filter: NotificationFilter = {}, enabled = true) {
  return useInfiniteQuery({
    queryKey: ["notifications", filter],
    enabled,
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/api/notifications", {
          params: {
            query: {
              ...(pageParam ? { before: pageParam } : {}),
              ...(filter.unread ? { unread: "1" } : {}),
              ...(filter.group ? { group: filter.group } : {}),
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.next_before ?? undefined,
  });
}

function useRefresh() {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: ["notifications"] });
    void client.invalidateQueries({ queryKey: ["notifications-unread"] });
  };
}

export function useReadNotification() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.POST("/api/notifications/{id}/read", { params: { path: { id } } })),
    onSettled: refresh,
  });
}

export function useReadAll() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/notifications/read-all")),
    onSettled: refresh,
  });
}

/** UI40-1: mark one notification unread again. */
export function useUnreadNotification() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/notifications/{id}/unread", { params: { path: { id } } })),
    onSettled: refresh,
  });
}

/** UI40-1: remove one notification (404 means it's already gone: fine). */
export function useRemoveNotification() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: number) => {
      const { response } = await api.DELETE("/api/notifications/{id}", { params: { path: { id } } });
      if (!response.ok && response.status !== 404) throw new Error("Couldn't remove. Try again.");
    },
    onSettled: refresh,
  });
}
