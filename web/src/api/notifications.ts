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

export function useNotifications() {
  return useInfiniteQuery({
    queryKey: ["notifications"],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/api/notifications", {
          params: { query: pageParam ? { before: pageParam } : {} },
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
