/** Catalog queries: areas, categories and the shops of an area (S1-09). */
import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type Area = components["schemas"]["Area"];
export type Category = components["schemas"]["Category"];
export type ListedShop = components["schemas"]["ListedShop"];
export type AreaShops = components["schemas"]["AreaShops"];

export function useAreas() {
  return useQuery({
    queryKey: ["areas"],
    queryFn: () => unwrap(api.GET("/api/areas")),
    staleTime: 5 * 60_000,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => unwrap(api.GET("/api/categories")),
    staleTime: 5 * 60_000,
  });
}

export function useAreaShops(areaId: number | null) {
  return useQuery({
    queryKey: ["shops", areaId],
    queryFn: () =>
      unwrap(api.GET("/api/shops", { params: { query: { area: areaId ?? 0 } } })),
    enabled: areaId !== null,
    refetchInterval: 60_000,
  });
}

export type ShopDetail = components["schemas"]["ShopDetail"];
export type Product = components["schemas"]["Product"];

export function useShop(shopId: number) {
  return useQuery({
    queryKey: ["shop", shopId],
    queryFn: () =>
      unwrap(api.GET("/api/shops/{id}", { params: { path: { id: shopId } } })),
    refetchInterval: 60_000,
  });
}
