/** Catalog queries: areas, categories and the shops of an area (S1-09). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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

export function useAreaShops(areaId: number | null, forMe = false) {
  return useQuery({
    queryKey: ["shops", areaId, forMe],
    queryFn: () =>
      unwrap(
        api.GET("/api/shops", {
          // C6: signed-in customers also get "Recommended for you".
          params: { query: { area: areaId ?? 0, ...(forMe ? { for_me: 1 } : {}) } },
        }),
      ),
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

export type SearchResults = components["schemas"]["SearchResults"];
export type FoundProduct = components["schemas"]["FoundProduct"];

/** S1-12: shops and items in the area; close spellings match. */
export function useSearch(areaId: number | null, q: string, category: string) {
  const query = { area: areaId ?? 0, q, ...(category ? { category } : {}) };
  return useQuery({
    queryKey: ["search", query],
    queryFn: () => unwrap(api.GET("/api/search", { params: { query } })),
    enabled: areaId !== null && q.length >= 2,
    staleTime: 30_000,
  });
}

/** A3: the area containing the phone's location (404: not served). */
export async function locateArea(lat: number, lng: number) {
  return unwrap(api.GET("/api/areas/locate", { params: { query: { lat, lng } } }));
}

/** A3: the barangays of an area, for the checkout select. */
export function useAreaBarangays(areaId: number | null) {
  return useQuery({
    queryKey: ["area-barangays", areaId],
    queryFn: () =>
      unwrap(api.GET("/api/areas/{id}/barangays", { params: { path: { id: areaId! } } })),
    enabled: areaId !== null,
    staleTime: 5 * 60_000,
  });
}

/** C6: the welcome survey answers (Account → Preferences). */
export type Preferences = components["schemas"]["PreferenceState"];
export type PreferenceAnswers = components["schemas"]["Preference"];

export function usePreferences(enabled: boolean) {
  return useQuery({
    queryKey: ["preferences"],
    queryFn: () => unwrap(api.GET("/api/me/preferences")),
    enabled,
  });
}

export function useSavePreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PreferenceAnswers) => unwrap(api.PUT("/api/me/preferences", { body })),
    onSuccess: (state) => {
      client.setQueryData(["preferences"], state);
      void client.invalidateQueries({ queryKey: ["shops"] });
    },
  });
}

export function useSkipPreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/me/preferences/skip")),
    onSuccess: (state) => client.setQueryData(["preferences"], state),
  });
}
