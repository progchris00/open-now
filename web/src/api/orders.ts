/** Customer order calls (S2-08 quote, S2-12 place, S3-04 track). */
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { turnstileToken, withTurnstile } from "@/lib/turnstile";

import { compressImage } from "@/lib/compress-image";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type QuoteRequest = components["schemas"]["QuoteRequest"];
export type Quote = components["schemas"]["Quote"];
export type PlaceOrder = components["schemas"]["PlaceOrder"];
export type Order = components["schemas"]["Order"];
export type OrderSummary = components["schemas"]["OrderSummary"];

export function useQuote(request: QuoteRequest | null) {
  return useQuery({
    queryKey: ["quote", request],
    queryFn: () => unwrap(api.POST("/api/orders/quote", { body: request! })),
    enabled: request !== null && request.lines.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function usePlaceOrder() {
  return useMutation({
    mutationFn: async ({ body, key }: { body: PlaceOrder; key: string }) => {
      const token = await turnstileToken("checkout");
      return unwrap(
        api.POST("/api/orders", {
          body,
          params: { header: withTurnstile(token, { "Idempotency-Key": key }) },
        }),
      );
    },
  });
}

export function useMyOrders() {
  return useQuery({
    queryKey: ["my-orders"],
    queryFn: () => unwrap(api.GET("/api/orders")),
  });
}

export function useMyOrder(id: number) {
  return useQuery({
    queryKey: ["my-order", id],
    queryFn: () => unwrap(api.GET("/api/orders/{id}", { params: { path: { id } } })),
    refetchInterval: 15_000,
  });
}

export function useCancelOrder(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      unwrap(api.POST("/api/orders/{id}/cancel", { params: { path: { id } }, body: { reason } })),
    onSuccess: (order) => client.setQueryData(["my-order", id], order),
  });
}

/** S3-02: the customer confirms an unusual order. */
/** C3: confirm the order with the texted code. */
export function useConfirmOrder(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      unwrap(
        api.POST("/api/orders/{id}/confirm", { params: { path: { id } }, body: { code } }),
      ),
    onSuccess: (order) => client.setQueryData(["my-order", id], order),
  });
}

/** C3: text a new code (at most every otp_resend_seconds). */
export function useResendOrderCode(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(api.POST("/api/orders/{id}/resend-code", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["my-order", id] }),
  });
}

/** S3-03: the customer answers the shop's change. */
export function useAnswerChange(orderId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ changeId, answer }: { changeId: number; answer: "approve" | "decline" | "cancel" }) => {
      const params = { path: { id: orderId, cid: changeId } };
      return answer === "approve"
        ? unwrap(api.POST("/api/orders/{id}/changes/{cid}/approve", { params }))
        : unwrap(
            api.POST("/api/orders/{id}/changes/{cid}/decline", {
              params,
              body: { cancel: answer === "cancel" },
            }),
          );
    },
    onSuccess: (order) => client.setQueryData(["my-order", orderId], order),
  });
}

/** P1: pay an accepted online order to the shop's own QR. */
export function orderQrUrl(orderId: number): string {
  return `/api/orders/${orderId}/payment-qr`;
}

export function usePayOrder(orderId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ reference, proof }: { reference: string; proof?: File | null }) =>
      unwrap(
        api.POST("/api/orders/{id}/pay", {
          params: { path: { id: orderId } },
          body: {
            reference,
            ...(proof ? { proof: (await compressImage(proof, "proof")) as unknown as string } : {}),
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
    onSettled: () => client.invalidateQueries({ queryKey: ["my-order", orderId] }),
  });
}
