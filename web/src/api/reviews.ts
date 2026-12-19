/** C9: order tabs, reviews, shop ratings and replies. */
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type OrderGroup = "active" | "delivered" | "cancelled" | "to_review";
export type ReviewInput = components["schemas"]["ReviewCreate"];
export type PublicReview = components["schemas"]["PublicReview"];

const PAGE = 20;

export function useOrderGroup(group: OrderGroup) {
  return useInfiniteQuery({
    queryKey: ["my-orders", group],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/api/orders", {
          params: { query: { group, ...(pageParam ? { before: pageParam } : {}) } },
        }),
      ),
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1].id : undefined),
  });
}

export function useOrderCounts(enabled = true) {
  return useQuery({
    queryKey: ["my-orders", "counts"],
    queryFn: () => unwrap(api.GET("/api/orders/counts")),
    enabled,
  });
}

export function useReviewOrder(orderId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ReviewInput) =>
      unwrap(api.POST("/api/orders/{id}/review", { params: { path: { id: orderId } }, body })),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["my-orders"] });
      void client.invalidateQueries({ queryKey: ["my-order", orderId] });
    },
  });
}

export function useShopReviews(shopId: number) {
  return useQuery({
    queryKey: ["shop-reviews", shopId],
    queryFn: () =>
      unwrap(api.GET("/api/shops/{id}/reviews", { params: { path: { id: shopId } } })),
  });
}

export function useMerchantReviews() {
  return useQuery({
    queryKey: ["merchant-reviews"],
    queryFn: () => unwrap(api.GET("/api/merchant/reviews")),
  });
}

export function useReplyToReview() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reply }: { id: number; reply: string }) =>
      unwrap(api.POST("/api/merchant/reviews/{id}/reply", { params: { path: { id } }, body: { reply } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["merchant-reviews"] }),
  });
}

export function useRiderRating() {
  return useQuery({
    queryKey: ["rider-rating"],
    queryFn: () => unwrap(api.GET("/api/rider/rating")),
  });
}
