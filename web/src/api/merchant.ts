/** The merchant's own shop: sign-up, ID photo, products, hours, check-in. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError, unwrap } from "./client";
import type { components } from "./schema";

export type MerchantShop = components["schemas"]["MerchantShop"];
export type ShopSignUp = components["schemas"]["ShopSignUp"];
export type Product = components["schemas"]["Product"];
/** What the merchant sends for a product: option ids are the server's. */
export type ProductInput = Partial<Omit<Product, "id" | "options">> & {
  options?: { name: string; price_change: string }[];
};
export type Hours = components["schemas"]["Hours"];
export type CheckIn = components["schemas"]["CheckIn"];
export type CheckInRequest = components["schemas"]["CheckInRequest"];

/**
 * The merchant's shop; null when the signed-in person has no shop (404) or
 * is not a merchant yet (403), so the screen can offer the sign-up.
 */
export function useMerchantShop() {
  return useQuery({
    queryKey: ["merchant-shop"],
    queryFn: async (): Promise<MerchantShop | null> => {
      try {
        return await unwrap(api.GET("/api/merchant/shop"));
      } catch (error) {
        if (error instanceof ApiError && [403, 404].includes(error.status)) return null;
        throw error;
      }
    },
  });
}

export function useSignUpShop() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ShopSignUp) => unwrap(api.POST("/api/merchant/shop", { body })),
    onSuccess: (shop) => {
      client.setQueryData(["merchant-shop"], shop);
      void client.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

export function useUploadIdPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (photo: File) =>
      unwrap(
        api.POST("/api/merchant/shop/id-photo", {
          body: { photo: photo as unknown as string },
          bodySerializer: (body) => {
            const form = new FormData();
            form.append("photo", body.photo as unknown as Blob);
            return form;
          },
        }),
      ),
    onSuccess: (shop) => client.setQueryData(["merchant-shop"], shop),
  });
}

export function useMerchantProducts() {
  return useQuery({
    queryKey: ["merchant-products"],
    queryFn: () => unwrap(api.GET("/api/merchant/products")),
  });
}

export function useSaveProduct() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: ProductInput }) =>
      id === undefined
        ? unwrap(api.POST("/api/merchant/products", { body: body as Product }))
        : unwrap(
            api.PATCH("/api/merchant/products/{id}", {
              params: { path: { id } },
              body: body as Partial<Product>,
            }),
          ),
    onSettled: () => client.invalidateQueries({ queryKey: ["merchant-products"] }),
  });
}

export function useHours() {
  return useQuery({
    queryKey: ["merchant-hours"],
    queryFn: () => unwrap(api.GET("/api/merchant/hours")),
  });
}

export function useSetHours() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Hours) => unwrap(api.PUT("/api/merchant/hours", { body })),
    onSuccess: (hours) => client.setQueryData(["merchant-hours"], hours),
  });
}

export function useCheckIn() {
  return useQuery({
    queryKey: ["merchant-checkin"],
    queryFn: () => unwrap(api.GET("/api/merchant/checkin")),
  });
}

export function useAnswerCheckIn() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CheckInRequest) =>
      unwrap(api.POST("/api/merchant/checkin", { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["merchant-checkin"] }),
  });
}
