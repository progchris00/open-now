"use client";

/**
 * UI15-4: one Location filter for admin lists. All locations, one area, or a
 * place from the PSGC list (Province → City/Municipality → Barangay, each
 * optional). Kept in the address: ?area=1, or ?province=&city=&barangay=.
 */
import { useState } from "react";

import { useBarangays, useCities, useProvinces } from "@/api/places";
import { useAreas } from "@/api/catalog";

import { Select } from "./field";

export type Where = { area?: number; province?: string; city?: string; barangay?: string };

export function whereFrom(params: URLSearchParams): Where {
  const area = Number(params.get("area")) || undefined;
  if (area) return { area };
  const out: Where = {};
  for (const key of ["province", "city", "barangay"] as const) {
    const v = params.get(key);
    if (v) out[key] = v;
  }
  return out;
}

/** The address params for a Where (others cleared). */
export function whereParams(where: Where): Record<string, string> {
  return {
    area: where.area ? String(where.area) : "",
    province: where.province ?? "",
    city: where.city ?? "",
    barangay: where.barangay ?? "",
  };
}

export function LocationFilter({ where, onChange }: { where: Where; onChange: (where: Where) => void }) {
  const areas = useAreas();
  const [placeMode, setPlaceMode] = useState(false);
  const byPlace = placeMode || Boolean(where.province);
  const value = where.area ? `area:${where.area}` : byPlace ? "place" : "";
  const provinces = useProvinces();
  const cities = useCities(byPlace ? (where.province ?? "") : "");
  const barangays = useBarangays(byPlace ? (where.city ?? "") : "");

  const pick = (choice: string) => {
    if (choice === "place") {
      setPlaceMode(true);
      onChange({});
      return;
    }
    setPlaceMode(false);
    onChange(choice.startsWith("area:") ? { area: Number(choice.slice(5)) } : {});
  };

  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-sm font-semibold">
        Location
        <Select className="w-auto" value={value} onChange={(e) => pick(e.target.value)}>
          <option value="">All locations</option>
          <optgroup label="Areas">
            {areas.data?.map((a) => (
              <option key={a.id} value={`area:${a.id}`}>
                {a.name}
                {a.paused ? " (paused)" : ""}
              </option>
            ))}
          </optgroup>
          <option value="place">Choose a place…</option>
        </Select>
      </label>
      {byPlace && (
        <>
          <label className="grid gap-1 text-sm font-semibold">
            Province
            <Select className="w-auto" value={where.province ?? ""} onChange={(e) => onChange(e.target.value ? { province: e.target.value } : {})}>
              <option value="">Any province</option>
              {provinces.data?.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            City / Municipality
            <Select
              className="w-auto"
              disabled={!where.province}
              value={where.city ?? ""}
              onChange={(e) => onChange({ province: where.province, ...(e.target.value ? { city: e.target.value } : {}) })}
            >
              <option value="">Any city or municipality</option>
              {cities.data?.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Barangay
            <Select
              className="w-auto"
              disabled={!where.city}
              value={where.barangay ?? ""}
              onChange={(e) => onChange({ province: where.province, city: where.city, ...(e.target.value ? { barangay: e.target.value } : {}) })}
            >
              <option value="">Any barangay</option>
              {barangays.data?.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </Select>
          </label>
        </>
      )}
    </div>
  );
}
