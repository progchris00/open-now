"use client";

/**
 * UI15-3: Province → City/Municipality → Barangay, from the official PSGC
 * list (/api/places). Used by the customer, merchant and rider forms. Native
 * selects: type a letter to jump, quick on phones, read well by screen
 * readers. Each choice clears the ones below it. The last province is
 * remembered on this device to save a step next time.
 */
import { useId, useState } from "react";

import { useBarangays, useCities, usePlace, useProvinces } from "@/api/places";
import { Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/I18nProvider";

export type PickedPlace = { code: string; name: string; label: string };

const LAST = "openow.place.province";
function lastProvince(): string {
  try {
    return localStorage.getItem(LAST) ?? "";
  } catch {
    return "";
  }
}

type Props = {
  /** The chosen barangay's PSGC code (or null). */
  value: string | null | undefined;
  onChange: (place: PickedPlace | null) => void;
  /** Shown under the barangay box (e.g. a server error). */
  error?: string;
  required?: boolean;
  className?: string;
};

export function PlacePicker({ value, onChange, error, required, className }: Props) {
  const t = useT();
  const id = useId();
  const saved = usePlace(value);
  // What the person picked; until then, what the saved code says, then the last province used.
  const [province, setProvince] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const provinceCode = province ?? saved.data?.province_code ?? (value ? "" : lastProvince());
  const cityCode = city ?? (province === null ? (saved.data?.city_code ?? "") : "");
  const provinces = useProvinces();
  const cities = useCities(provinceCode);
  const barangays = useBarangays(cityCode);
  const provinceName = provinces.data?.find((p) => p.code === provinceCode)?.name ?? "";
  const cityName = cities.data?.find((c) => c.code === cityCode)?.name ?? "";

  const pickProvince = (code: string) => {
    setProvince(code);
    setCity("");
    onChange(null);
    try {
      localStorage.setItem(LAST, code);
    } catch {
      // Private mode: not remembered.
    }
  };
  const pickCity = (code: string) => {
    if (province === null) setProvince(provinceCode);
    setCity(code);
    onChange(null);
  };
  const pickBarangay = (code: string) => {
    const b = barangays.data?.find((x) => x.code === code);
    onChange(b ? { code: b.code, name: b.name, label: `${b.name}, ${cityName}, ${provinceName}` } : null);
  };

  const label = "grid gap-1.5 text-sm font-bold";
  return (
    <fieldset className={cn("grid gap-3 sm:grid-cols-3", className)}>
      <legend className="sr-only">{t("Address area")}</legend>
      <label className={label} htmlFor={`${id}-p`}>
        {t("Province")}
        <Select id={`${id}-p`} required={required} value={provinceCode} onChange={(e) => pickProvince(e.target.value)} disabled={provinces.isPending}>
          <option value="">{provinces.isPending ? t("Loading…") : t("Choose province")}</option>
          {provinces.data?.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </Select>
      </label>
      <label className={label} htmlFor={`${id}-c`}>
        {t("City / Municipality")}
        <Select id={`${id}-c`} required={required} value={cityCode} onChange={(e) => pickCity(e.target.value)} disabled={!provinceCode || cities.isPending}>
          <option value="">{!provinceCode ? t("Choose a province first") : cities.isPending ? t("Loading…") : t("Choose city or municipality")}</option>
          {cities.data?.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>
      </label>
      <label className={label} htmlFor={`${id}-b`}>
        {t("Barangay")}
        <Select
          id={`${id}-b`}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? `${id}-e` : undefined}
          value={value && barangays.data?.some((b) => b.code === value) ? value : ""}
          onChange={(e) => pickBarangay(e.target.value)}
          disabled={!cityCode || barangays.isPending}
        >
          <option value="">{!cityCode ? t("Choose a city first") : barangays.isPending ? t("Loading…") : t("Choose barangay")}</option>
          {barangays.data?.map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
        </Select>
        {error && (
          <span id={`${id}-e`} role="alert" className="text-sm font-normal text-danger">
            {error}
          </span>
        )}
      </label>
      {(provinces.isError || cities.isError || barangays.isError) && (
        <p role="alert" className="text-sm text-danger sm:col-span-3">
          {t("The list of places could not be loaded. Check your connection and try again.")}
        </p>
      )}
    </fieldset>
  );
}
