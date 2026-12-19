/** T3: Balik Suki, each shop's own points and rewards. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type Program = components["schemas"]["Program"];
export type Reward = components["schemas"]["Reward"];

export function useShopSuki(shopId: number) {
  return useQuery({
    queryKey: ["suki", "shop", shopId],
    queryFn: () => unwrap(api.GET("/api/shops/{id}/suki", { params: { path: { id: shopId } } })),
  });
}

export function useMyPoints() {
  return useQuery({ queryKey: ["suki", "mine"], queryFn: () => unwrap(api.GET("/api/me/points")) });
}

export function useSukiProgram() {
  return useQuery({
    queryKey: ["suki", "program"],
    queryFn: () => unwrap(api.GET("/api/merchant/balik-suki")),
  });
}

export function useSaveSukiProgram() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Program>) =>
      unwrap(api.PUT("/api/merchant/balik-suki", { body: body as Program })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["suki"] }),
  });
}

export function useSukiRewards() {
  return useQuery({
    queryKey: ["suki", "rewards"],
    queryFn: () => unwrap(api.GET("/api/merchant/balik-suki/rewards")),
  });
}

export function useAddSukiReward() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { product: number; points: number; per_month?: number | null; stock?: number | null }) =>
      unwrap(api.POST("/api/merchant/balik-suki/rewards", { body: body as Reward })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["suki", "rewards"] }),
  });
}

export function useToggleSukiReward() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      unwrap(
        api.PATCH("/api/merchant/balik-suki/rewards/{id}", {
          params: { path: { id } },
          body: { active },
        }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["suki", "rewards"] }),
  });
}

export function useSukiStats() {
  return useQuery({
    queryKey: ["suki", "stats"],
    queryFn: () => unwrap(api.GET("/api/merchant/balik-suki/stats")),
  });
}
