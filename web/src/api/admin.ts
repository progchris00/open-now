/** Admin calls: shop and rider approvals (S3-19), dispatch (S3-10). */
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

export type AdminRider = components["schemas"]["AdminRider"];
export type DispatchRow = components["schemas"]["DispatchRow"];

export function useAdminRiders() {
  return useQuery({
    queryKey: ["admin-riders"],
    queryFn: () => unwrap(api.GET("/api/admin/riders")),
    refetchInterval: 30_000,
  });
}

export function riderPhotoUrl(riderId: number, kind: "license" | "selfie"): string {
  return `/api/admin/riders/${riderId}/photos/${kind}`;
}

export function useApproveRider() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.POST("/api/admin/riders/{id}/approve", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-riders"] }),
  });
}

export function useDispatchList() {
  return useQuery({
    queryKey: ["admin-dispatch"],
    queryFn: () => unwrap(api.GET("/api/admin/dispatch")),
    refetchInterval: 15_000,
  });
}

export function useAssignRider() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ order, rider }: { order: number; rider: number }) =>
      unwrap(
        api.POST("/api/admin/orders/{id}/assign", {
          params: { path: { id: order } },
          body: { rider },
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-dispatch"] }),
  });
}

export type Bill = components["schemas"]["Bill"];

export function useAdminBills() {
  return useQuery({
    queryKey: ["admin-bills"],
    queryFn: () => unwrap(api.GET("/api/admin/bills")),
  });
}

export function useRecordPayment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: number;
      body: { amount: string; receipt_number: string; coordinator: string };
    }) => unwrap(api.POST("/api/admin/bills/{id}/payments", { params: { path: { id } }, body })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-bills"] }),
  });
}
