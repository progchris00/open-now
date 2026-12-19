/** C7: the signed-in person's profile: name, addresses, number, delete. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { compressImage } from "@/lib/compress-image";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type SavedAddress = components["schemas"]["Address"];

export function useUpdateName() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => unwrap(api.PATCH("/api/auth/me", { body: { name } })),
    onSuccess: (account) => client.setQueryData(["me"], account),
  });
}

export function useAddresses(enabled = true) {
  return useQuery({
    queryKey: ["addresses"],
    queryFn: () => unwrap(api.GET("/api/me/addresses")),
    enabled,
  });
}

export function useSaveAddress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Partial<SavedAddress> }) =>
      id
        ? unwrap(api.PATCH("/api/me/addresses/{id}", { params: { path: { id } }, body }))
        : unwrap(api.POST("/api/me/addresses", { body: body as SavedAddress })),
    onSettled: () => client.invalidateQueries({ queryKey: ["addresses"] }),
  });
}

export function useDeleteAddress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.DELETE("/api/me/addresses/{id}", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["addresses"] }),
  });
}

export function useSendNumberCode() {
  return useMutation({
    // UI8-2: admins also send the code from their authenticator app.
    mutationFn: (input: string | { mobile: string; authenticator_code?: string }) =>
      unwrap(
        api.POST("/api/me/mobile/code", {
          body: typeof input === "string" ? { mobile: input } : input,
        }),
      ),
  });
}

export function useChangeNumber() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { mobile: string; code: string }) =>
      unwrap(api.POST("/api/me/mobile", { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["me"] }),
  });
}

export function useDeleteAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/me/delete", { body: { confirm: "DELETE" } })),
    onSuccess: () => {
      client.setQueryData(["me"], null);
      void client.invalidateQueries();
    },
  });
}

/** C8: Senior/PWD ID photos for the discount. */
export type DiscountId = components["schemas"]["DiscountId"];

export function useDiscountIds(enabled = true) {
  return useQuery({
    queryKey: ["discount-ids"],
    queryFn: () => unwrap(api.GET("/api/me/discount-ids")),
    enabled,
  });
}

export function discountIdUrl(id: number): string {
  return `/api/me/discount-ids/${id}/file`;
}

export function orderDiscountIdUrl(orderId: number): string {
  return `/api/merchant/orders/${orderId}/discount-id`;
}

export function useUploadDiscountId() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      kind: "senior" | "pwd";
      name_on_id: string;
      photo: File;
    }) =>
      unwrap(
        api.POST("/api/me/discount-ids", {
          body: {
            ...body,
            photo: (await compressImage(body.photo, "document")) as unknown as string,
            consent: true,
          },
          bodySerializer: (values) => {
            const form = new FormData();
            for (const [key, value] of Object.entries(values)) {
              form.append(key, (value as unknown) instanceof Blob ? (value as unknown as Blob) : String(value));
            }
            return form;
          },
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["discount-ids"] }),
  });
}

export function useDeleteDiscountId() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.DELETE("/api/me/discount-ids/{id}", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["discount-ids"] }),
  });
}

/** T2: how much this customer may pay in cash at a shop (shown before checkout). */
export function useCodLimit(shopId: number | undefined) {
  return useQuery({
    queryKey: ["me", "cod-limit", shopId],
    queryFn: () => unwrap(api.GET("/api/me/cod-limit", { params: { query: { shop_id: shopId ?? 0 } } })),
    enabled: shopId !== undefined,
  });
}
