/**
 * UI15-2/3: Philippine places (PSGC) for every address picker.
 * Province → City/Municipality → Barangay; lists change only with a PSGC
 * refresh, so they are kept for a day.
 */
import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type Place = components["schemas"]["Place"];
export type PlaceCity = components["schemas"]["City"];
export type PlaceHit = components["schemas"]["PlaceHit"];

const DAY = 24 * 60 * 60_000;

export function useProvinces() {
  return useQuery({ queryKey: ["places", "provinces"], queryFn: () => unwrap(api.GET("/api/places/provinces")), staleTime: DAY, gcTime: DAY });
}

export function useCities(province: string) {
  return useQuery({
    queryKey: ["places", "cities", province],
    queryFn: () => unwrap(api.GET("/api/places/cities", { params: { query: { province } } })),
    enabled: province.length === 9,
    staleTime: DAY,
    gcTime: DAY,
  });
}

export function useBarangays(city: string) {
  return useQuery({
    queryKey: ["places", "barangays", city],
    queryFn: () => unwrap(api.GET("/api/places/barangays", { params: { query: { city } } })),
    enabled: city.length === 9,
    staleTime: DAY,
    gcTime: DAY,
  });
}

/** One barangay with its city and province (fills a picker from a saved code). */
export function usePlace(code: string | null | undefined) {
  return useQuery({
    queryKey: ["places", "barangay", code],
    queryFn: () => unwrap(api.GET("/api/places/barangays/{code}", { params: { path: { code: code! } } })),
    enabled: Boolean(code && code.length === 9),
    staleTime: DAY,
  });
}
