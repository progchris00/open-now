/** Admin calls: shop approvals (S3-19). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type AdminShop = components["schemas"]["AdminShop"];
export type ShopStatusChange = components["schemas"]["ShopStatus"];

export function useAdminShops() {
  return useQuery({
    queryKey: ["admin-shops"],
    queryFn: () => unwrap(api.GET("/api/admin/shops")),
    refetchInterval: 30_000,
  });
}

/** The private ID photo URL; the browser sends the admin's session. */
export function idPhotoUrl(shopId: number): string {
  return `/api/admin/shops/${shopId}/id-photo`;
}

export function useApproveShop() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.POST("/api/admin/shops/{id}/approve", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-shops"] }),
  });
}

export function useSetShopStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ShopStatusChange }) =>
      unwrap(
        api.POST("/api/admin/shops/{id}/status", { params: { path: { id } }, body }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-shops"] }),
  });
}
