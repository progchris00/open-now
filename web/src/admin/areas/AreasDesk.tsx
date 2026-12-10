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
import { useEffect, useState } from "react";

import {
  type AdminArea,
  useAdminAreas,
  useAreaPreview,
  useDeleteArea,
  useSaveArea,
} from "@/api/admin";
import { ApiError, errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";
import { type AreaCircle, type AreasDriver, AreasMap } from "@/components/map/AreasMap";
import type { MapConfig } from "@/components/map/config";

import { Badge } from "../ui/badge";
import { kmBetween } from "@/components/map/circle";

import { Button } from "../ui/button";
import { useAdminConfirm as useConfirm } from "../ui/confirm";
import { Field, Input, Textarea } from "../ui/field";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { PageHeader } from "../ui/page-header";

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
};

const EMPTY: Draft = {
  name: "", province: "", lat: "", lng: "", radius: "10", barangays: "", base: "", perKm: "", minFee: "",
};

const money = (value: string | null | undefined) => (value == null ? "" : String(Number(value)));
const orNull = (value: string) => (value.trim() === "" ? null : Number(value));

/** DRF field errors ({radius_km: ["..."]}) mapped onto the form's fields. */
const SERVER_FIELD: Record<string, keyof Draft> = {
  name: "name", province: "province", lat: "lat", lng: "lng", radius_km: "radius", barangays: "barangays",
  delivery_base_fee: "base", delivery_per_km: "perKm", delivery_min_fee: "minFee",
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
  const moved =
    Number(draft.lat) !== area.lat ||
    Number(draft.lng) !== area.lng ||
    Number(draft.radius) !== Number(area.radius_km);
  const at = useSettled(
    moved && circleOf(draft, area.id)
      ? { lat: Number(draft.lat), lng: Number(draft.lng), radius: Number(draft.radius) }
      : null,
  );
  const preview = useAreaPreview(area.id, at);
  if (!moved) return null;
  return (
    <ul aria-label="Change preview" className="grid gap-1.5 rounded-xl border border-ad-line bg-ad-raised p-3">
      <li>
        <span className="text-ad-muted">Before:</span> {Number(area.radius_km)} km around {round(area.lat, 5)},{" "}
        {round(area.lng, 5)}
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
  const [inUse, setInUse] = useState<string | null>(
    area.shops > 0 ? `${area.shops} ${area.shops === 1 ? "shop uses" : "shops use"} this area.` : null,
  );

  const onDelete = async () => {
    const answer = await confirm({
      title: `Delete ${area.name}?`,
      body: "The area is removed for good. The audit log keeps a record.",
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
        <p>
          {inUse} It can&apos;t be deleted; turn it off instead.
        </p>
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
      <Button
        variant="danger"
        size="sm"
        className="justify-self-start"
        disabled={remove.isPending}
        onClick={() => void onDelete()}
      >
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
  return all.filter(
    (other) => other.id !== circle.id && kmBetween(circle.center, other.center) < circle.radiusKm + other.radiusKm,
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
  const set = (key: keyof Draft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [key]: event.target.value });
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
      barangays: draft.barangays.split("\n").map((name) => name.trim()).filter(Boolean),
      delivery_base_fee: orNull(draft.base) as unknown as string,
      delivery_per_km: orNull(draft.perKm) as unknown as string,
      delivery_min_fee: orNull(draft.minFee) as unknown as string,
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
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Name" error={problem("name")}>
          <Input required value={draft.name} onChange={set("name")} />
        </Field>
        <Field label="Province" error={problem("province")}>
          <Input required value={draft.province} onChange={set("province")} />
        </Field>
        <Field label="Center latitude" error={problem("lat")}>
          <Input required inputMode="decimal" value={draft.lat} onChange={set("lat")} />
        </Field>
        <Field label="Center longitude" error={problem("lng")}>
          <Input required inputMode="decimal" value={draft.lng} onChange={set("lng")} />
        </Field>
        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <Button variant="secondary" size="sm" onClick={useMyLocation}>
            Use my location
          </Button>
          <span className="text-sm text-ad-muted">{locating ?? "Or click the map to place the centre."}</span>
        </div>
        {clashes.length > 0 && (
          <p role="alert" className="rounded-lg bg-ad-red-soft px-3 py-2 text-sm text-ad-red md:col-span-2">
            This would overlap {clashes.join(", ")}. Areas can&apos;t overlap: move it or make it smaller.
          </p>
        )}
        <Field label="Radius (km)" error={problem("radius")} hint="Openow works within this distance of the center.">
          <Input required inputMode="decimal" value={draft.radius} onChange={set("radius")} />
        </Field>
        <Field label="Barangays" error={problem("barangays")} hint="One per line. Customers pick from these at checkout.">
          <Textarea rows={4} value={draft.barangays} onChange={set("barangays")} />
        </Field>
        <Field label="Delivery base fee (₱)" error={problem("base")} hint="Empty: the global setting.">
          <Input inputMode="decimal" value={draft.base} onChange={set("base")} />
        </Field>
        <Field label="Delivery fee per km (₱)" error={problem("perKm")} hint="Empty: the global setting.">
          <Input inputMode="decimal" value={draft.perKm} onChange={set("perKm")} />
        </Field>
        <Field label="Minimum delivery fee (₱)" error={problem("minFee")} hint="Optional.">
          <Input inputMode="decimal" value={draft.minFee} onChange={set("minFee")} />
        </Field>
      </div>
      {draft.base !== "" && draft.perKm !== "" && (
        <p className="text-sm text-ad-muted">
          Example: 2.5 km → ₱
          {Math.max(Number(draft.base) + Number(draft.perKm) * 2.5, Number(draft.minFee || 0)).toFixed(2)}{" "}
          (before rounding).
        </p>
      )}
      {outside && (
        <div role="alert" className="grid gap-2 rounded-xl bg-ad-amber-soft p-3 text-ad-amber-ink">
          <p className="font-bold">
            {outside.length} {outside.length === 1 ? "shop" : "shops"} would be outside the area
            and will be paused:
          </p>
          <ul className="list-disc pl-5">
            {outside.map((shop) => (
              <li key={shop.id}>{shop.name}</li>
            ))}
          </ul>
          <Button variant="danger" onClick={() => send(true)} disabled={save.isPending}>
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
      <div className="flex gap-2">
        <Button type="submit" disabled={save.isPending}>
          Save area
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
      {area && <DeleteArea area={area} onDone={onDone} />}
    </form>
  );
}

function AreaRow({ area, selected, onEdit }: { area: AdminArea; selected: boolean; onEdit: () => void }) {
  const barangays = (area.barangays ?? []).length;
  return (
    <article
      aria-label={area.name}
      aria-current={selected || undefined}
      className={`grid gap-2 rounded-xl border bg-ad-surface p-4 ${selected ? "border-ad-green ring-2 ring-ad-green-soft" : "border-ad-line"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-[19px] font-bold">
          {area.name} <span className="text-base font-normal text-ad-muted">{area.province}</span>
        </h2>
        <Badge tone={!area.active ? "red" : area.paused ? "amber" : "green"}>
          {!area.active ? "Off" : area.paused ? "Paused" : "Working"}
        </Badge>
      </div>
      <p className="ad-num text-ad-muted">
        {Number(area.radius_km)} km radius, {area.shops} {area.shops === 1 ? "shop" : "shops"}, {barangays}{" "}
        {barangays === 1 ? "barangay" : "barangays"}
      </p>
      {!selected && (
        <Button variant="secondary" size="sm" className="justify-self-start" onClick={onEdit}>
          Edit
        </Button>
      )}
    </article>
  );
}

type Editing = { id: number | "new"; draft: Draft } | null;

type ScreenProps = { mapDriver?: AreasDriver; mapConfig?: MapConfig };

export function AreasDesk({ mapDriver, mapConfig }: ScreenProps = {}) {
  const areas = useAdminAreas();
  const [editing, setEditing] = useState<Editing>(null);
  const area = areas.data?.find((row) => row.id === editing?.id);
  const edit = (row: AdminArea) => setEditing({ id: row.id, draft: draftOf(row) });
  const setDraft = (draft: Draft) => setEditing((now) => (now ? { ...now, draft } : now));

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

  return (
    <section aria-labelledby="areas-heading" className="grid gap-6">
      <PageHeader
        id="areas-heading"
        title="Service areas"
        description={
          <>
            Shops get their area from their map pin, and customers&apos; pins must be inside the shop&apos;s area. Areas
            can&apos;t overlap.
          </>
        }
        actions={!editing && <Button onClick={() => setEditing({ id: "new", draft: EMPTY })}>Add area</Button>}
      />
      {/* UI5-6: the map first, full width; the form and the list below it. */}
      <div className="grid gap-6">
        <div>
          <AreasMap
            className="h-[40vh] min-h-64 md:h-[55vh] md:min-h-[24rem]"
            circles={circles}
            selected={draftCircle ? draftCircle.id : null}
            driver={mapDriver}
            config={mapConfig}
            onSelect={(id) => {
              const row = areas.data?.find((candidate) => candidate.id === id);
              if (row && !editing) edit(row);
            }}
            onMove={(center) =>
              editing &&
              setDraft({ ...editing.draft, lat: round(center.latitude, 6), lng: round(center.longitude, 6) })
            }
            onResize={(km) => editing && setDraft({ ...editing.draft, radius: round(km, 1) })}
          />
        </div>
        <div className={cn("grid content-start gap-6", editing && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]")}>
          {editing && (
            <div className="rounded-xl border border-ad-line bg-ad-surface p-4 lg:order-2 lg:self-start">
              <h2 className="mb-3 text-[19px] font-bold">{area ? `Edit ${area.name}` : "New area"}</h2>
              <AreaForm
                key={String(editing.id)}
                area={area}
                draft={editing.draft}
                setDraft={setDraft}
                onDone={() => setEditing(null)}
                clashes={draftCircle ? overlaps(draftCircle, circles).map((c) => c.name) : []}
              />
            </div>
          )}
          <div className={cn("grid content-start gap-3", !editing && "md:grid-cols-2 xl:grid-cols-3")}>
          {areas.isPending && <Skeleton label="Loading areas" lines={5} />}
          {areas.isError && (
            <ErrorState message="Areas could not be loaded." onRetry={() => void areas.refetch()} />
          )}
          {areas.data?.length === 0 && <EmptyState title="No areas yet." />}
          {areas.data?.map((row) => (
            <AreaRow key={row.id} area={row} selected={row.id === editing?.id} onEdit={() => edit(row)} />
          ))}
          </div>
        </div>
      </div>
    </section>
  );
}
