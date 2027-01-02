"use client";

/**
 * A3 Service areas: where Openow works. Each area is a center and a radius;
 * areas may not overlap. Making an area smaller first lists the shops that
 * would fall outside; saving then pauses them.
 *
 * AD1: every area is a circle on the map. Dragging the middle pin moves the
 * area being edited, dragging the edge pin changes its radius; the fields
 * follow (and still work without a map). Before saving, the panel shows what
 * the change does. An unused area can be deleted; one in use is turned off.
 * UI4-6: the same behaviour in the admin console's own design.
 */
import { ChevronRight, Pencil, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import { type AdminArea, useAdminAreas, useAreaPreview, useAreaRegions, useAreaPins, useAreaStats, useDeleteArea, useSaveArea } from "@/api/admin";
import { ApiError, errorMessage } from "@/api/client";
import { useCities, useProvinces } from "@/api/places";
import { cn } from "@/lib/cn";
import { type AreaCircle, type AreasDriver, AreasMap, type MapShop, type MapSpot } from "@/components/map/AreasMap";
import type { MapConfig } from "@/components/map/config";

import { Badge } from "../ui/badge";
import { kmBetween } from "@/components/map/circle";

import { Button, IconButton } from "../ui/button";
import { useAdminConfirm as useConfirm } from "../ui/confirm";
import { Field, Input, Select, Textarea } from "../ui/field";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { PageHeader } from "../ui/page-header";

import { regionHref } from "./Regions";
import { Can, useCan } from "../shell/useRole";

type Draft = {
  name: string;
  province: string;
  lat: string;
  lng: string;
  radius: string;
  barangays: string;
  base: string;
  perKm: string;
  minFee: string;
  /** UI15-8: the PSGC province and the cities/municipalities covered. */
  provinceCode: string;
  cityCodes: string[];
};

const EMPTY: Draft = {
  name: "",
  province: "",
  lat: "",
  lng: "",
  radius: "10",
  barangays: "",
  base: "",
  perKm: "",
  minFee: "",
  provinceCode: "",
  cityCodes: [],
};

const money = (value: string | null | undefined) => (value == null ? "" : String(Number(value)));
const orNull = (value: string) => (value.trim() === "" ? null : Number(value));

/** DRF field errors ({radius_km: ["..."]}) mapped onto the form's fields. */
const SERVER_FIELD: Record<string, keyof Draft> = {
  name: "name",
  province: "province",
  lat: "lat",
  lng: "lng",
  radius_km: "radius",
  barangays: "barangays",
  delivery_base_fee: "base",
  delivery_per_km: "perKm",
  delivery_min_fee: "minFee",
};

function serverProblems(error: unknown): Partial<Record<keyof Draft, string>> {
  if (!(error instanceof ApiError) || error.status !== 400 || !error.body || typeof error.body !== "object") return {};
  const out: Partial<Record<keyof Draft, string>> = {};
  for (const [key, value] of Object.entries(error.body as Record<string, unknown>)) {
    const field = SERVER_FIELD[key];
    const text = Array.isArray(value) ? value.find((v) => typeof v === "string") : undefined;
    if (field && text) out[field] = text;
  }
  return out;
}

function draftOf(area: AdminArea): Draft {
  return {
    name: area.name,
    province: area.province,
    lat: String(area.lat),
    lng: String(area.lng),
    radius: String(Number(area.radius_km)),
    barangays: (area.barangays ?? []).join("\n"),
    base: money(area.delivery_base_fee),
    perKm: money(area.delivery_per_km),
    minFee: money(area.delivery_min_fee),
    provinceCode: area.province_code ?? "",
    cityCodes: area.city_codes ?? [],
  };
}

type Outside = { id: number; name: string }[];

const round = (value: number, places: number) => String(Number(value.toFixed(places)));

type Problems = Partial<Record<keyof Draft, string>>;

const isNumber = (text: string) => text.trim() !== "" && Number.isFinite(Number(text));

/**
 * UI5-2: what is wrong with the draft, per field. A latitude past 90 (say,
 * the longitude typed in the wrong box) made the map throw and the page
 * crash; now the map skips it and the field says so.
 */
export function checkDraft(draft: Draft): Problems {
  const problems: Problems = {};
  if (draft.lat !== "" && !(isNumber(draft.lat) && Math.abs(Number(draft.lat)) <= 90)) {
    problems.lat = "Latitude is between -90 and 90.";
  }
  if (draft.lng !== "" && !(isNumber(draft.lng) && Math.abs(Number(draft.lng)) <= 180)) {
    problems.lng = "Longitude is between -180 and 180.";
  }
  if (draft.radius !== "") {
    if (!isNumber(draft.radius) || Number(draft.radius) <= 0) problems.radius = "More than 0 km.";
    else if (!/^\d+(\.\d{1,2})?$/.test(draft.radius.trim())) problems.radius = "Up to 2 decimal places.";
  }
  for (const key of ["base", "perKm", "minFee"] as const) {
    if (draft[key].trim() !== "" && !(isNumber(draft[key]) && Number(draft[key]) >= 0)) problems[key] = "Enter an amount.";
  }
  return problems;
}

/** The draft's circle, or null while its numbers are incomplete or out of range. */
function circleOf(draft: Draft, id: AreaCircle["id"]): AreaCircle | null {
  const latitude = Number(draft.lat);
  const longitude = Number(draft.lng);
  const radiusKm = Number(draft.radius);
  const problems = checkDraft(draft);
  if (draft.lat === "" || draft.lng === "" || problems.lat || problems.lng || !Number.isFinite(latitude + longitude) || !(radiusKm > 0)) {
    return null;
  }
  return { id, name: draft.name || "New area", center: { latitude, longitude }, radiusKm, active: true };
}

/** Waits until typing or dragging stops before asking the server. */
function useSettled<T>(value: T, ms = 400): T {
  const [settled, setSettled] = useState(value);
  const key = JSON.stringify(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- value by key
  }, [key, ms]);
  return settled;
}

/** AD1: what the moved or resized area does, before saving. */
function ChangePreview({ area, draft }: { area: AdminArea; draft: Draft }) {
  const moved = Number(draft.lat) !== area.lat || Number(draft.lng) !== area.lng || Number(draft.radius) !== Number(area.radius_km);
  const at = useSettled(moved && circleOf(draft, area.id) ? { lat: Number(draft.lat), lng: Number(draft.lng), radius: Number(draft.radius) } : null);
  const preview = useAreaPreview(area.id, at);
  if (!moved) return null;
  return (
    <ul aria-label="Change preview" className="grid gap-1.5 rounded-xl border border-ad-line bg-ad-raised p-3">
      <li>
        <span className="text-ad-muted">Before:</span> {Number(area.radius_km)} km around {round(area.lat, 5)}, {round(area.lng, 5)}
      </li>
      <li>
        <span className="text-ad-muted">After:</span> {Number(draft.radius)} km around {draft.lat}, {draft.lng}
      </li>
      {preview.data && (
        <li className={preview.data.shops_outside > 0 ? "font-semibold text-ad-amber-ink" : "text-ad-muted"}>
          {preview.data.shops_outside === 0
            ? "Every shop stays inside."
            : `${preview.data.shops_outside} ${preview.data.shops_outside === 1 ? "shop" : "shops"} would be outside and paused.`}{" "}
          {preview.data.riders} {preview.data.riders === 1 ? "rider works" : "riders work"} in this area.
        </li>
      )}
    </ul>
  );
}

/** AD1: delete an unused area; an area in use can only be turned off. */
function DeleteArea({ area, onDone }: { area: AdminArea; onDone: () => void }) {
  const confirm = useConfirm();
  const remove = useDeleteArea();
  const save = useSaveArea();
  const [inUse, setInUse] = useState<string | null>(area.shops > 0 ? `${area.shops} ${area.shops === 1 ? "shop uses" : "shops use"} this area.` : null);

  const onDelete = async () => {
    const answer = await confirm({
      title: `Delete ${area.name}?`,
      body: "The area is removed for good.",
      confirmLabel: "Delete area",
      danger: true,
      typeToConfirm: "DELETE",
    });
    if (!answer.ok) return;
    remove.mutate(area.id, {
      onSuccess: onDone,
      onError: (error) => {
        if (error instanceof ApiError && error.status === 409) {
          setInUse(errorMessage(error, "Shops, riders or orders use this area."));
        }
      },
    });
  };

  const onTurnOff = async () => {
    const answer = await confirm({
      title: `Turn off ${area.name}?`,
      body: "Customers can't order from its shops until it is turned on again.",
      confirmLabel: "Turn off",
      danger: true,
    });
    if (answer.ok) save.mutate({ id: area.id, body: { active: false } }, { onSuccess: onDone });
  };

  if (inUse) {
    return (
      <div className="grid gap-2 rounded-xl border border-ad-line p-3">
        <p>{inUse} It can&apos;t be deleted; turn it off instead.</p>
        {area.active && (
          <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => void onTurnOff()}>
            Turn off area
          </Button>
        )}
        {save.isError && (
          <p role="alert" className="text-ad-red">
            {errorMessage(save.error, "The area could not be turned off.")}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="grid gap-1">
      <Button variant="danger" size="sm" className="justify-self-start" disabled={remove.isPending} busy={remove.isPending} onClick={() => void onDelete()}>
        Delete area
      </Button>
      {remove.isError && !inUse && (
        <p role="alert" className="text-sm text-ad-red">
          {errorMessage(remove.error, "The area could not be deleted.")}
        </p>
      )}
    </div>
  );
}

type FormProps = {
  area?: AdminArea;
  draft: Draft;
  setDraft: (draft: Draft) => void;
  onDone: () => void;
  /** UI9-4: the other areas this draft would overlap, to warn before Save. */
  clashes?: string[];
};

/** UI9-4: areas whose circle the given one would overlap (the server refuses overlaps). */
export function overlaps(circle: AreaCircle, all: AreaCircle[]): AreaCircle[] {
  return all.filter((other) => other.id !== circle.id && kmBetween(circle.center, other.center) < circle.radiusKm + other.radiusKm);
}

/** UI15-8: the PSGC province and the cities/municipalities the area covers. */
function PlacesCovered({ draft, setDraft, error }: { draft: Draft; setDraft: (d: Draft) => void; error?: string }) {
  const provinces = useProvinces();
  const cities = useCities(draft.provinceCode);
  return (
    <section aria-labelledby="area-places" className="grid gap-3">
      <h3 id="area-places" className="text-sm font-semibold text-ad-muted">
        Places covered
      </h3>
      <Field label="Province" error={error}>
        <Select
          required={!draft.province}
          value={draft.provinceCode}
          onChange={(e) => {
            const p = provinces.data?.find((x) => x.code === e.target.value);
            setDraft({ ...draft, provinceCode: e.target.value, province: p?.name ?? draft.province, cityCodes: [] });
          }}
        >
          <option value="">{draft.province && !draft.provinceCode ? `${draft.province} (choose from the list)` : "Choose province"}</option>
          {provinces.data?.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      {draft.provinceCode && (
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-sm font-semibold">Cities and municipalities</legend>
          <div className="grid max-h-48 gap-0.5 overflow-y-auto rounded-lg border border-ad-line p-2 sm:grid-cols-2">
            {cities.data?.map((c) => {
              const on = draft.cityCodes.includes(c.code);
              return (
                <label key={c.code} className="flex items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-ad-raised">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => setDraft({ ...draft, cityCodes: on ? draft.cityCodes.filter((x) => x !== c.code) : [...draft.cityCodes, c.code] })}
                    className="size-4 accent-[var(--ad-green)]"
                  />
                  {c.name}
                </label>
              );
            })}
          </div>
          <p className="text-sm text-ad-muted">{draft.cityCodes.length} chosen. Shops and riders there count toward this area.</p>
        </fieldset>
      )}
    </section>
  );
}

function AreaForm({ area, draft, setDraft, onDone, clashes = [] }: FormProps) {
  const [locating, setLocating] = useState<string | null>(null);
  const useMyLocation = () => {
    const geo = globalThis.navigator?.geolocation;
    if (!geo) return setLocating("This browser can't share its location.");
    setLocating("Finding you…");
    geo.getCurrentPosition(
      (found) => {
        setLocating(`Placed here (within about ${Math.round(found.coords.accuracy)} m).`);
        setDraft({ ...draft, lat: found.coords.latitude.toFixed(6), lng: found.coords.longitude.toFixed(6) });
      },
      () => setLocating("Location is off. Allow it in the browser, or click the map."),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };
  const save = useSaveArea();
  const [outside, setOutside] = useState<Outside | null>(null);
  const [tried, setTried] = useState(false);
  const set = (key: keyof Draft) => (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value });
  const local = checkDraft(draft);
  const server = serverProblems(save.error);
  const problem = (key: keyof Draft) => local[key] ?? (tried ? server[key] : undefined);

  const send = (confirm: boolean) => {
    const body = {
      name: draft.name.trim(),
      province: draft.province.trim(),
      lat: Number(draft.lat),
      lng: Number(draft.lng),
      radius_km: Number(draft.radius) as unknown as string,
      barangays: draft.barangays
        .split("\n")
        .map((name) => name.trim())
        .filter(Boolean),
      delivery_base_fee: orNull(draft.base) as unknown as string,
      delivery_per_km: orNull(draft.perKm) as unknown as string,
      delivery_min_fee: orNull(draft.minFee) as unknown as string,
      ...(draft.provinceCode ? { province_code: draft.provinceCode, city_codes: draft.cityCodes } : {}),
      ...(confirm ? { confirm: true } : {}),
    };
    save.mutate(
      { id: area?.id, body },
      {
        onSuccess: onDone,
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) {
            const reply = error.body as { code?: string; shops?: Outside };
            if (reply.code === "shops_outside") setOutside(reply.shops ?? []);
          }
        },
      },
    );
  };

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (Object.keys(local).length > 0) return;
        setTried(true);
        send(false);
      }}
    >
      <section aria-labelledby="area-name" className="grid gap-3">
        <h3 id="area-name" className="text-sm font-semibold text-ad-muted">
          Area name
        </h3>
        <Field label="Name" error={problem("name")}>
          <Input required value={draft.name} onChange={set("name")} />
        </Field>
      </section>
      <PlacesCovered draft={draft} setDraft={setDraft} error={problem("province")} />
      {/* UI16-2: fields sized to what they hold, not stretched full width. */}
      <section aria-labelledby="area-map" className="grid gap-3">
        <h3 id="area-map" className="text-sm font-semibold text-ad-muted">
          Coverage on the map
        </h3>
        <div className="grid gap-3 sm:grid-cols-[10rem_10rem_minmax(0,1fr)] sm:items-end">
          <Field label="Center latitude" error={problem("lat")}>
            <Input required inputMode="decimal" value={draft.lat} onChange={set("lat")} />
          </Field>
          <Field label="Center longitude" error={problem("lng")}>
            <Input required inputMode="decimal" value={draft.lng} onChange={set("lng")} />
          </Field>
          <div className="pb-0.5">
            <Button variant="secondary" size="sm" onClick={useMyLocation}>
              Use my location
            </Button>
          </div>
        </div>
        <p className="text-sm text-ad-muted">{locating ?? "Or click the map to place the centre."}</p>
        {clashes.length > 0 && (
          <p role="alert" className="rounded-lg bg-ad-red-soft px-3 py-2 text-sm text-ad-red">
            This would overlap {clashes.join(", ")}. Areas can&apos;t overlap: move it or make it smaller.
          </p>
        )}
        <div data-size="short" className="w-36">
          <Field label="Radius (km)" error={problem("radius")} hint="From the center.">
            <Input required inputMode="decimal" value={draft.radius} onChange={set("radius")} />
          </Field>
        </div>
        <Field label="Barangays" error={problem("barangays")} hint="One per line. Customers pick from these at checkout.">
          <Textarea rows={3} value={draft.barangays} onChange={set("barangays")} />
        </Field>
      </section>
      <section aria-labelledby="area-fees" className="grid gap-3">
        <h3 id="area-fees" className="text-sm font-semibold text-ad-muted">
          Delivery fees
        </h3>
        <fieldset aria-label="Delivery fees" className="grid gap-1">
          <div data-row className="grid gap-3 sm:grid-cols-3">
            <Field label="Delivery base fee (₱)" error={problem("base")}>
              <Input inputMode="decimal" placeholder="Global" value={draft.base} onChange={set("base")} />
            </Field>
            <Field label="Delivery fee per km (₱)" error={problem("perKm")}>
              <Input inputMode="decimal" placeholder="Global" value={draft.perKm} onChange={set("perKm")} />
            </Field>
            <Field label="Minimum delivery fee (₱)" error={problem("minFee")}>
              <Input inputMode="decimal" placeholder="None" value={draft.minFee} onChange={set("minFee")} />
            </Field>
          </div>
          <p className="text-sm text-ad-muted">Empty uses the global settings.</p>
        </fieldset>
      </section>
      {draft.base !== "" && draft.perKm !== "" && (
        <p className="text-sm text-ad-muted">
          Example: 2.5 km → ₱{Math.max(Number(draft.base) + Number(draft.perKm) * 2.5, Number(draft.minFee || 0)).toFixed(2)} (before rounding).
        </p>
      )}
      {outside && (
        <div role="alert" className="grid gap-2 rounded-xl bg-ad-amber-soft p-3 text-ad-amber-ink">
          <p className="font-bold">
            {outside.length} {outside.length === 1 ? "shop" : "shops"} would be outside the area and will be paused:
          </p>
          <ul className="list-disc pl-5">
            {outside.map((shop) => (
              <li key={shop.id}>{shop.name}</li>
            ))}
          </ul>
          <Button variant="danger" onClick={() => send(true)} disabled={save.isPending} busy={save.isPending}>
            Pause them and save
          </Button>
        </div>
      )}
      {area && <ChangePreview area={area} draft={draft} />}
      {save.isError && !outside && Object.keys(server).length === 0 && (
        <p role="alert" className="text-ad-red">
          {errorMessage(save.error, "The area could not be saved.")}
        </p>
      )}
      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-ad-line bg-ad-surface px-4 py-3">
        <Button type="submit" disabled={save.isPending} busy={save.isPending}>
          Save area
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
      {area && (
        <Can cap="operations">
          <DeleteArea area={area} onDone={onDone} />
        </Can>
      )}
    </form>
  );
}

function AreaRow({ area, selected, onEdit, onShow }: { area: AdminArea; selected: boolean; onEdit: () => void; onShow?: () => void }) {
  const canChange = useCan("operations");
  const barangays = (area.barangays ?? []).length;
  return (
    <article
      aria-label={area.name}
      aria-current={selected || undefined}
      className={`grid gap-1.5 rounded-xl border bg-ad-surface p-3 ${selected ? "border-ad-green ring-2 ring-ad-green-soft" : "border-ad-line"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h5 className="text-[17px] font-bold">
          {onShow ? (
            <button type="button" aria-label={`Show ${area.name} on the map`} onClick={onShow} className="text-left hover:underline">
              {area.name}
            </button>
          ) : (
            area.name
          )}{" "}
          <span className="text-sm font-normal text-ad-muted">{area.province}</span>
        </h5>
        <Badge tone={!area.active ? "red" : area.paused ? "amber" : "green"}>{!area.active ? "Off" : area.paused ? "Paused" : "Working"}</Badge>
      </div>
      <p className="ad-num text-ad-muted">
        {Number(area.radius_km)} km radius, {area.shops} {area.shops === 1 ? "shop" : "shops"}, {barangays} {barangays === 1 ? "barangay" : "barangays"}
      </p>
      {!selected && canChange && (
        <IconButton label={`Edit ${area.name}`} className="justify-self-start text-ad-green" onClick={onEdit}>
          <Pencil aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </article>
  );
}

type Editing = { id: number | "new"; draft: Draft } | null;

type ScreenProps = { mapDriver?: AreasDriver; mapConfig?: MapConfig };

const FOCUS_KEY = "openow.admin.areas.focus";
function linkedArea(): number | null {
  try {
    return Number(new URLSearchParams(window.location.search).get("area")) || null;
  } catch {
    return null;
  }
}

function savedFocus(): number | "all" | null {
  try {
    // UI21-3: "Edit" on a region page opens /admin/areas?area=<id>.
    const linked = Number(new URLSearchParams(window.location.search).get("area"));
    if (linked) return linked;
    const raw = localStorage.getItem(FOCUS_KEY);
    return raw === "all" ? "all" : Number(raw) || null;
  } catch {
    return null;
  }
}

type Stat = NonNullable<ReturnType<typeof useAreaStats>["data"]>[number];
/** Fewer than 1 rider per 5 shops is flagged. */
const fewRiders = (s: Stat) => s.shops > 0 && s.riders * 5 < s.shops;
const BARS = ["w-0", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-[50%]", "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full"];
const SPARK = ["h-0.5", "h-[10%]", "h-[20%]", "h-[30%]", "h-[40%]", "h-[50%]", "h-[60%]", "h-[70%]", "h-[80%]", "h-[90%]", "h-full"];

function Spark({ values, label }: { values: number[]; label: string }) {
  const top = Math.max(1, ...values);
  return (
    <span role="img" aria-label={label} className="flex h-8 items-end gap-0.5">
      {values.map((v, i) => (
        <span key={i} className={cn("w-1.5 rounded-t bg-ad-green/70", SPARK[Math.round((v / top) * 10)])} />
      ))}
    </span>
  );
}

/** UI15-8: one area's figures. */
function AreaFigures({ stat }: { stat: Stat }) {
  const cards: [string, number, string][] = [
    ["Shops", stat.shops, `${stat.shops_open_today} open today`],
    ["Riders", stat.riders, `${stat.riders_online} online now`],
    ["Barangays", stat.barangays, "covered"],
    ["Customers", stat.customers, "ordered in 90 days"],
    ["Orders this week", stat.orders_week, "last 7 days"],
  ];
  return (
    <section role="group" aria-label={`${stat.name} at a glance`} className="grid gap-3">
      {/* UI43-6: a card per figure, like every other page. */}
      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 max-sm:gap-2 sm:grid-cols-[repeat(3,minmax(0,1fr))] xl:grid-cols-[repeat(5,minmax(0,1fr))]">
        {cards.map(([label, n, sub]) => (
          <div
            key={label}
            className="relative grid min-w-0 content-start gap-1 overflow-hidden rounded-xl border border-ad-line bg-ad-surface px-4 py-3.5 max-sm:px-3"
          >
            <span className="text-sm font-semibold text-ad-muted">{label}</span>
            <strong className="ad-num text-[28px] leading-tight font-extrabold max-sm:text-[22px]">{n.toLocaleString("en-PH")}</strong>
            <span className="text-xs text-ad-muted">{sub}</span>
            {label === "Orders this week" && <Spark values={stat.orders_7d} label={`Orders per day: ${stat.orders_7d.join(", ")}`} />}
          </div>
        ))}
      </div>
      <p className={cn("text-sm", fewRiders(stat) ? "font-semibold text-ad-amber-ink" : "text-ad-muted")}>
        {stat.riders} {stat.riders === 1 ? "rider" : "riders"} for {stat.shops} {stat.shops === 1 ? "shop" : "shops"}
        {fewRiders(stat) ? ". Few riders for this many shops." : "."}
      </p>
    </section>
  );
}

/** UI15-8: every area side by side. */
function AreasCompared({ stats, onPick }: { stats: Stat[]; onPick: (id: number) => void }) {
  const top = (key: "shops" | "riders" | "customers" | "orders_week") => Math.max(1, ...stats.map((s) => s[key]));
  const bar = (n: number, max: number) => (
    <span className="flex items-center gap-2">
      <span className="h-2 w-24 overflow-hidden rounded-full bg-ad-raised">
        <span className={cn("block h-full rounded-full bg-ad-green", BARS[Math.round((n / max) * 10)])} />
      </span>
      <span className="ad-num">{n.toLocaleString("en-PH")}</span>
    </span>
  );
  return (
    <div className="overflow-x-auto rounded-xl border border-ad-line bg-ad-surface">
      <table className="w-full text-[15px]">
        <caption className="sr-only">Areas compared</caption>
        <thead className="bg-ad-raised text-left text-sm text-ad-muted">
          <tr>
            {["Area", "Shops", "Riders", "Customers", "Orders this week", "Trend"].map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.id} aria-label={s.name} className="border-t border-ad-line">
              <th scope="row" className="px-3 py-2.5 text-left">
                <button type="button" className="font-semibold text-ad-ink hover:underline" onClick={() => onPick(s.id)}>
                  {s.name}
                </button>
                {fewRiders(s) && <span className="ml-2 text-xs font-semibold text-ad-amber-ink">Few riders</span>}
              </th>
              <td className="px-3 py-2.5">{bar(s.shops, top("shops"))}</td>
              <td className="px-3 py-2.5">{bar(s.riders, top("riders"))}</td>
              <td className="px-3 py-2.5">{bar(s.customers, top("customers"))}</td>
              <td className="px-3 py-2.5">{bar(s.orders_week, top("orders_week"))}</td>
              <td className="px-3 py-2.5">
                <Spark values={s.orders_7d} label={`${s.name} orders per day: ${s.orders_7d.join(", ")}`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * UI16-2: the areas grouped by region, then province; each region folds.
 * UI21-4: this is the page's one region list: the 3 busiest regions, up to 5
 * areas each (plus the one being edited), "See all" per region and a link to
 * every region. Editing stays here (the pencil on each area).
 */
const TOP_REGIONS = 3;
const AREAS_PER_REGION = 5;

function AreasByRegion({
  areas,
  editingId,
  onEdit,
  onShow,
}: {
  areas: AdminArea[];
  editingId: number | "new" | null;
  onEdit: (a: AdminArea) => void;
  onShow: (a: AdminArea) => void;
}) {
  const [closed, setClosed] = useState<string[]>([]);
  const allRegions = useAreaRegions();
  const totalRegions = (allRegions.data ?? []).filter((r) => r.code !== "none").length;
  const regions = new Map<string, { code: string; list: AdminArea[] }>();
  for (const a of areas) {
    const region = a.region_name || "No region yet";
    const entry = regions.get(region) ?? { code: a.region_code || "none", list: [] };
    entry.list.push(a);
    regions.set(region, entry);
  }
  const ranked = [...regions.entries()].sort(([an, a], [bn, b]) => b.list.length - a.list.length || an.localeCompare(bn));
  const shown = ranked.filter(([, r], i) => i < TOP_REGIONS || r.list.some((a) => a.id === editingId));
  return (
    <nav aria-label="Areas by region" className="grid gap-4">
      <h2 className="text-[19px] font-bold">Areas</h2>
      {shown.map(([region, { code, list }]) => {
        const open = !closed.includes(region);
        const sortedAreas = [...list].sort((a, b) => a.name.localeCompare(b.name));
        const visible = sortedAreas.filter((a, i) => i < AREAS_PER_REGION || a.id === editingId);
        const provinces = new Map<string, AdminArea[]>();
        for (const a of visible) provinces.set(a.province, [...(provinces.get(a.province) ?? []), a]);
        return (
          <section key={region} className="grid gap-2">
            <h3 className="text-sm font-semibold text-ad-muted">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setClosed((now) => (open ? [...now, region] : now.filter((r) => r !== region)))}
                className="flex w-full items-center justify-between gap-2 text-left hover:text-ad-ink"
              >
                {region} <span className="ad-num rounded-full bg-ad-raised px-2 text-xs">{list.length}</span>
              </button>
            </h3>
            {open &&
              [...provinces.entries()]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([province, rows]) => (
                  <div key={province} className="grid gap-2 pl-2">
                    <h4 className="text-sm font-semibold">{province}</h4>
                    {rows.map((row) => (
                      <AreaRow key={row.id} area={row} selected={row.id === editingId} onEdit={() => onEdit(row)} onShow={() => onShow(row)} />
                    ))}
                  </div>
                ))}
            {open && (
              <Link
                href={regionHref(code)}
                aria-label={`${list.length === 1 ? "See 1 area" : `See all ${list.length} areas`} in ${region}`}
                className="inline-flex items-center gap-1 justify-self-start pl-2 text-sm font-semibold text-ad-green hover:underline"
              >
                {list.length === 1 ? "See 1 area" : `See all ${list.length} areas`}
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
            )}
          </section>
        );
      })}
      {totalRegions > 0 && (
        <div className="border-t border-ad-line pt-3">
          <Link href="/admin/areas/regions" className="inline-flex items-center gap-1 text-sm font-semibold text-ad-green hover:underline">
            View all regions ({totalRegions})
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      )}
    </nav>
  );
}

export function AreasDesk({ mapDriver, mapConfig }: ScreenProps = {}) {
  const canChange = useCan("operations");
  const areas = useAdminAreas();
  const stats = useAreaStats();
  const [editing, setEditing] = useState<Editing>(null);
  const [picked, setPicked] = useState<number | "all" | null>(savedFocus);
  // UI21-4: "Edit" on a region page (?area=<id>) opens that area's editor.
  const [linked, setLinked] = useState<number | null>(linkedArea);
  if (linked && areas.data) {
    const row = areas.data.find((a) => a.id === linked);
    setLinked(null);
    if (row && !editing) setEditing({ id: row.id, draft: draftOf(row) });
  }
  const area = areas.data?.find((row) => row.id === editing?.id);
  const edit = (row: AdminArea) => setEditing({ id: row.id, draft: draftOf(row) });
  const setDraft = (draft: Draft) => setEditing((now) => (now ? { ...now, draft } : now));
  // UI15-8: one area (the last chosen, or the first) or all of them.
  const focusId: number | "all" | null = picked === "all" ? "all" : areas.data?.some((a) => a.id === picked) ? picked : (areas.data?.[0]?.id ?? null);
  const pick = (next: number | "all") => {
    setPicked(next);
    try {
      localStorage.setItem(FOCUS_KEY, String(next));
    } catch {
      // Private mode: not remembered.
    }
  };
  const all = focusId === "all";
  // UI16-3: what shows on the map besides the areas.
  const [showShops, setShowShops] = useState(true);
  const [showRiders, setShowRiders] = useState(false);
  const pins = useAreaPins(typeof focusId === "number" ? focusId : null);
  const mapShops: MapShop[] = showShops
    ? (pins.data?.shops ?? []).map((p) => ({ id: p.id, name: p.name, at: { latitude: p.lat, longitude: p.lng }, photo: p.photo, state: p.state }))
    : [];
  const mapRiders: MapSpot[] = showRiders
    ? (pins.data?.riders ?? []).map((r) => ({ id: `rider-${r.id}`, kind: "rider", at: { latitude: r.lat, longitude: r.lng }, label: r.name }))
    : [];
  const focusStat = typeof focusId === "number" ? stats.data?.find((s) => s.id === focusId) : undefined;

  const circles: AreaCircle[] = (areas.data ?? [])
    .filter((row) => row.id !== editing?.id)
    .map((row) => ({
      id: row.id,
      name: row.name,
      center: { latitude: row.lat, longitude: row.lng },
      radiusKm: Number(row.radius_km),
      active: row.active ?? true,
    }));
  const draftCircle = editing ? circleOf(editing.draft, editing.id) : null;
  if (draftCircle) circles.push(draftCircle);
  // While editing, the map zooms to the area being edited.
  const focus = editing
    ? typeof editing.id === "number"
      ? [editing.id]
      : undefined
    : all
      ? (areas.data ?? []).map((a) => a.id)
      : focusId
        ? [focusId]
        : undefined;

  return (
    <section aria-labelledby="areas-heading" className="grid gap-6">
      <PageHeader
        id="areas-heading"
        title="Service areas"
        description={<>Shops get their area from their map pin, and customers&apos; pins must be inside the shop&apos;s area. Areas can&apos;t overlap.</>}
        // UI26: the Area filter is an icon beside "Add area"; it opens a small menu.
        actions={
          <>
            {areas.data && areas.data.length > 0 && (
              <AreaFilter label={focusId ? (areas.data.find((x) => x.id === focusId)?.name ?? "") : ""}>
                <label className="grid gap-1 text-sm font-semibold">
                  Area
                  <Select value={String(focusId ?? "")} onChange={(e) => pick(e.target.value === "all" ? "all" : Number(e.target.value))}>
                    <option value="all">All areas</option>
                    {areas.data.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </label>
              </AreaFilter>
            )}
            {!editing && canChange && <Button onClick={() => setEditing({ id: "new", draft: EMPTY })}>Add area</Button>}
          </>
        }
      ></PageHeader>
      {/* UI16-2: figures on top; the map on the left, the areas on the right. */}
      {all && stats.data && stats.data.length > 0 && <AreasCompared stats={stats.data} onPick={pick} />}
      {!all && focusStat && <AreaFigures stat={focusStat} />}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="grid gap-2 lg:sticky lg:top-20">
          <fieldset className="flex flex-wrap items-center gap-4 text-sm">
            <legend className="sr-only">Show on map</legend>
            <span aria-hidden="true" className="font-semibold text-ad-muted">
              Show on map:
            </span>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={showShops} onChange={(e) => setShowShops(e.target.checked)} className="size-4 accent-[var(--ad-green)]" />
              Shops
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={showRiders} onChange={(e) => setShowRiders(e.target.checked)} className="size-4 accent-[var(--ad-green)]" />
              Riders online
            </label>
            <span className="flex items-center gap-3 text-xs text-ad-muted">
              <span className="flex items-center gap-1">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-ad-green" />
                Open
              </span>
              <span className="flex items-center gap-1">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-ad-muted" />
                Closed
              </span>
              <span className="flex items-center gap-1">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-ad-amber" />
                No answer
              </span>
            </span>
          </fieldset>
          <AreasMap
            className={all ? "h-[24vh] min-h-48 md:h-[32vh] md:min-h-[16rem] lg:h-[50vh]" : "h-[40vh] min-h-64 md:h-[55vh] md:min-h-[24rem] lg:h-[70vh]"}
            circles={circles}
            selected={draftCircle ? draftCircle.id : null}
            focus={focus}
            shops={mapShops}
            spots={mapRiders}
            driver={mapDriver}
            config={mapConfig}
            onSelect={(id) => {
              const row = areas.data?.find((candidate) => candidate.id === id);
              if (row && !editing) {
                pick(row.id);
                edit(row);
              }
            }}
            onMove={(center) => editing && setDraft({ ...editing.draft, lat: round(center.latitude, 6), lng: round(center.longitude, 6) })}
            onResize={(km) => editing && setDraft({ ...editing.draft, radius: round(km, 1) })}
          />
        </div>
        <div className="grid content-start gap-3">
          {areas.isPending && <Skeleton label="Loading areas" lines={5} />}
          {areas.isError && <ErrorState message="Areas could not be loaded." onRetry={() => void areas.refetch()} />}
          {areas.data?.length === 0 && <EmptyState title="No areas yet." />}
          {areas.data && areas.data.length > 0 && (
            <AreasByRegion areas={areas.data} editingId={editing?.id ?? null} onEdit={edit} onShow={(row) => pick(row.id)} />
          )}
        </div>
      </div>
      {editing && (
        // UI15-8: edit in a side panel; the map stays usable beside it on wide screens.
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="area-panel"
          className="fixed inset-x-0 bottom-0 z-40 grid max-h-[75vh] grid-rows-[auto_minmax(0,1fr)] rounded-t-2xl border border-ad-line bg-ad-surface shadow-2xl lg:inset-y-0 lg:right-0 lg:left-auto lg:max-h-none lg:w-[30rem] lg:rounded-none lg:rounded-l-2xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-ad-line px-4 py-3">
            <h2 id="area-panel" className="text-[19px] font-bold">
              {area ? `Edit ${area.name}` : "New area"}
            </h2>
            <IconButton label="Close" onClick={() => setEditing(null)}>
              <X aria-hidden="true" className="size-5" />
            </IconButton>
          </header>
          <div className="overflow-y-auto px-4 pt-3">
            <AreaForm
              key={String(editing.id)}
              area={area}
              draft={editing.draft}
              setDraft={setDraft}
              onDone={() => setEditing(null)}
              clashes={draftCircle ? overlaps(draftCircle, circles).map((c) => c.name) : []}
            />
          </div>
        </div>
      )}
    </section>
  );
}

/** UI26: a filter icon with a small menu (Esc or a click outside closes it). */
function AreaFilter({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <IconButton
        ref={button}
        label={label ? `Filter by area, 1 set: ${label}` : "Filter by area"}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn("border", label ? "border-ad-green bg-ad-green-soft text-ad-green" : "border-ad-field")}
      >
        <SlidersHorizontal aria-hidden="true" className="size-5" />
        {label && (
          <span
            aria-hidden="true"
            className="ad-num absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-ad-green px-1 text-center text-xs font-bold text-ad-on-fill"
          >
            1
          </span>
        )}
      </IconButton>
      {open && (
        <div
          id={id}
          role="group"
          aria-label="Filter by area"
          className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-ad-line bg-ad-surface p-3 shadow-lg max-sm:right-auto max-sm:left-0"
        >
          {children}
        </div>
      )}
    </div>
  );
}
