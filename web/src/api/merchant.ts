/** The merchant's own shop: sign-up, ID photo, products, hours, check-in. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { compressImage } from "@/lib/compress-image";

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
    mutationFn: async (photo: File) =>
      unwrap(
        api.POST("/api/merchant/shop/id-photo", {
          body: { photo: (await compressImage(photo, "document")) as unknown as string },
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

/** UI15-5: pass an interval to keep checking (an admin's poke pops up). */
export function useCheckIn(refetchInterval?: number) {
  return useQuery({
    queryKey: ["merchant-checkin"],
    queryFn: () => unwrap(api.GET("/api/merchant/checkin")),
    refetchInterval,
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

export type ShopOrder = components["schemas"]["MerchantOrder"];
type OrderAction = "accept" | "reject" | "preparing" | "ready" | "received" | "cash-issue" | "return-received";

export function useShopOrders() {
  return useQuery({
    queryKey: ["shop-orders"],
    queryFn: () => unwrap(api.GET("/api/merchant/orders")),
    // New orders must show fast; the board polls on weak signal too.
    refetchInterval: 10_000,
  });
}

export function useOrderAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: number;
      action: OrderAction;
      reason?: string;
    }): Promise<unknown> => {
      const path = { params: { path: { id } } };
      switch (action) {
        case "accept":
          return unwrap(api.POST("/api/merchant/orders/{id}/accept", path));
        case "reject":
          return unwrap(
            api.POST("/api/merchant/orders/{id}/reject", {
              ...path,
              body: { reason: reason ?? "" },
            }),
          );
        case "preparing":
          return unwrap(api.POST("/api/merchant/orders/{id}/preparing", path));
        case "ready":
          return unwrap(api.POST("/api/merchant/orders/{id}/ready", path));
        case "return-received":
          return unwrap(api.POST("/api/merchant/orders/{id}/return-received", path));
        case "received":
          return unwrap(api.POST("/api/merchant/orders/{id}/received", path));
        case "cash-issue":
          return unwrap(
            api.POST("/api/merchant/orders/{id}/cash-issue", {
              ...path,
              body: { reason: reason ?? "" },
            }),
          );
      }
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["shop-orders"] }),
  });
}

export type MerchantBills = components["schemas"]["MerchantBills"];

export function useMerchantBills() {
  return useQuery({
    queryKey: ["merchant-bills"],
    queryFn: () => unwrap(api.GET("/api/merchant/bills")),
  });
}

export type OrderChange = components["schemas"]["OrderChange"];

/** S3-03: an item ran out; offer a replacement or not. */
export function useProposeChange(orderId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { item: number; replacement: number | null; note: string }) =>
      unwrap(
        api.POST("/api/merchant/orders/{id}/changes", {
          params: { path: { id: orderId } },
          body,
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["shop-orders"] }),
  });
}


function photoForm(body: { photo: string }) {
  const form = new FormData();
  form.append("photo", body.photo as unknown as Blob);
  return form;
}

/** M3: add or replace a product's photo (resized by the API). */
export function useUploadProductPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, photo }: { id: number; photo: File }) =>
      unwrap(
        api.POST("/api/merchant/products/{id}/photo", {
          params: { path: { id } },
          body: { photo: (await compressImage(photo, "photo")) as unknown as string },
          bodySerializer: photoForm,
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["merchant-products"] }),
  });
}

export function useRemoveProductPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.DELETE("/api/merchant/products/{id}/photo", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["merchant-products"] }),
  });
}

/** M3: the shop's cover photo. */
export function useUploadShopPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (photo: File) =>
      unwrap(
        api.POST("/api/merchant/shop/photo", {
          body: { photo: (await compressImage(photo, "photo")) as unknown as string },
          bodySerializer: photoForm,
        }),
      ),
    onSuccess: (shop) => client.setQueryData(["merchant-shop"], shop),
  });
}

export function useRemoveShopPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/merchant/shop/photo")),
    onSuccess: (shop) => client.setQueryData(["merchant-shop"], shop),
  });
}


/** M4: the shop's own Senior/PWD discount percent (never below the floor). */
export function useSetDiscountPercent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (percent: string) =>
      unwrap(
        api.PATCH("/api/merchant/shop/discount", {
          body: { senior_pwd_percent: percent },
        }),
      ),
    onSuccess: (shop) => client.setQueryData(["merchant-shop"], shop),
  });
}


export type RecordsFilters = { from: string; to: string; status: string; page: number };

/** M5: the shop's order history, day totals and cash ledger. */
export function useMerchantRecords(filters: RecordsFilters) {
  return useQuery({
    queryKey: ["merchant-records", filters],
    queryFn: () =>
      unwrap(
        api.GET("/api/merchant/records", {
          params: {
            query: {
              from: filters.from || undefined,
              to: filters.to || undefined,
              status: (filters.status || undefined) as never,
              page: filters.page,
            },
          },
        }),
      ),
    placeholderData: (previous) => previous,
  });
}

/** The CSV download address for the same filters (M5). */
export function recordsCsvHref(filters: Omit<RecordsFilters, "page">): string {
  const query = new URLSearchParams();
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (filters.status) query.set("status", filters.status);
  return `/api/merchant/records.csv?${query.toString()}`;
}

/** A6: the owner's staff list; disabling works at once. */
export function useMyStaff(enabled: boolean) {
  return useQuery({
    queryKey: ["my-staff"],
    queryFn: () => unwrap(api.GET("/api/merchant/staff")),
    enabled,
  });
}

export function useDisableStaff() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (member: number) =>
      unwrap(api.POST("/api/merchant/staff/{member}/disable", { params: { path: { member } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["my-staff"] }),
  });
}

/** M6: how complete the shop profile is (server computed). */
export type ShopProgress = components["schemas"]["Progress"];
export type ShopDocument = components["schemas"]["Document"];
export type DocumentKind = ShopDocument["kind"];

export function useShopProgress() {
  return useQuery({
    queryKey: ["shop-progress"],
    queryFn: () => unwrap(api.GET("/api/merchant/profile/progress")),
  });
}

export function useUpdateProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: components["schemas"]["PatchedProfile"]) =>
      unwrap(api.PATCH("/api/merchant/profile", { body })),
    onSuccess: (shop) => client.setQueryData(["merchant-shop"], shop),
    onSettled: () => client.invalidateQueries({ queryKey: ["shop-progress"] }),
  });
}

export function useShopDocuments(enabled = true) {
  return useQuery({
    queryKey: ["shop-documents"],
    queryFn: () => unwrap(api.GET("/api/merchant/documents")),
    enabled,
  });
}

export function useUploadDocument() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      kind,
      file,
      expiresOn,
    }: {
      kind: DocumentKind;
      file: File;
      expiresOn?: string;
    }) => {
      const compressed = await compressImage(file, "document");
      return unwrap(
        api.POST("/api/merchant/documents", {
          body: { kind, file: compressed as unknown as string },
          bodySerializer: () => {
            const form = new FormData();
            form.append("kind", kind);
            form.append("file", compressed);
            if (expiresOn) form.append("expires_on", expiresOn);
            return form;
          },
        }),
      );
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["shop-documents"] });
      void client.invalidateQueries({ queryKey: ["shop-progress"] });
    },
  });
}

export const merchantDocumentUrl = (id: number) => `/api/merchant/documents/${id}/file`;

/** M7: planned closures (Christmas, fiesta) on future dates. */
export type Closure = components["schemas"]["Closure"];
export type ClosureReason = components["schemas"]["PlanClosures"]["reason"];

export function useClosures() {
  return useQuery({
    queryKey: ["closures"],
    queryFn: () => unwrap(api.GET("/api/merchant/closures")),
  });
}

export function usePlanClosures() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { dates: string[]; reason: ClosureReason; message?: string }) =>
      unwrap(api.POST("/api/merchant/closures", { body })),
    onSuccess: (rows) => client.setQueryData(["closures"], rows),
  });
}

export function useCancelClosure() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (day: string) =>
      unwrap(api.DELETE("/api/merchant/closures/{day}", { params: { path: { day } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["closures"] }),
  });
}

/** M9: undo the last order step (Preparing or Ready) with a reason. */
export function useUndoStep() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      unwrap(
        api.POST("/api/merchant/orders/{id}/undo", {
          params: { path: { id } },
          body: { reason },
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["shop-orders"] }),
  });
}

/** P1: the shop checks its own GCash/Maya app, or refunds. */
export function usePaymentAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      reference,
    }: {
      id: number;
      action: "payment-received" | "payment-not-received" | "refund";
      reference?: string;
    }) => {
      const path = { params: { path: { id } } };
      if (action === "payment-received")
        return unwrap(api.POST("/api/merchant/orders/{id}/payment-received", path));
      if (action === "payment-not-received")
        return unwrap(api.POST("/api/merchant/orders/{id}/payment-not-received", { ...path, body: {} }));
      return unwrap(
        api.POST("/api/merchant/orders/{id}/refund", { ...path, body: { reference: reference ?? "" } }),
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["shop-orders"] }),
  });
}

export type PaymentQr = components["schemas"]["PaymentQr"];

export function paymentQrUrl(id: number): string {
  return `/api/merchant/payment-qrs/${id}/file`;
}

export function paymentProofUrl(orderId: number): string {
  return `/api/merchant/orders/${orderId}/payment-proof`;
}

export function usePaymentQrs() {
  return useQuery({
    queryKey: ["payment-qrs"],
    queryFn: () => unwrap(api.GET("/api/merchant/payment-qrs")),
  });
}

export function useSendQrCode() {
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/merchant/payment-qrs/code")),
  });
}

export function useUploadPaymentQr() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      provider: "gcash" | "maya" | "bank" | "other";
      account_name: string;
      number_last4: string;
      image: File;
      code: string;
    }) =>
      unwrap(
        api.POST("/api/merchant/payment-qrs", {
          body: { ...body, image: (await compressImage(body.image, "qr")) as unknown as string },
          bodySerializer: (values) => {
            const form = new FormData();
            for (const [key, value] of Object.entries(values)) {
              form.append(key, (value as unknown) instanceof Blob ? (value as unknown as Blob) : String(value));
            }
            return form;
          },
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["payment-qrs"] }),
  });
}
