"use client";

/**
 * A3 Service areas: where Openow works. Each area is a center and a radius;
 * areas may not overlap. Making an area smaller first lists the shops that
 * would fall outside; saving then pauses them.
 */
import { useState } from "react";

import { type AdminArea, useAdminAreas, useSaveArea } from "@/api/admin";
import { ApiError, errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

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

function AreaForm({ area, onDone }: { area?: AdminArea; onDone: () => void }) {
  const save = useSaveArea();
  const [draft, setDraft] = useState<Draft>(area ? draftOf(area) : EMPTY);
  const [outside, setOutside] = useState<Outside | null>(null);
  const set = (key: keyof Draft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [key]: event.target.value });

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
        send(false);
      }}
    >
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Name">
          <Input required value={draft.name} onChange={set("name")} />
        </Field>
        <Field label="Province">
          <Input required value={draft.province} onChange={set("province")} />
        </Field>
        <Field label="Center latitude">
          <Input required inputMode="decimal" value={draft.lat} onChange={set("lat")} />
        </Field>
        <Field label="Center longitude">
          <Input required inputMode="decimal" value={draft.lng} onChange={set("lng")} />
        </Field>
        <Field label="Radius (km)" hint="Openow works within this distance of the center.">
          <Input required inputMode="decimal" value={draft.radius} onChange={set("radius")} />
        </Field>
        <Field label="Barangays" hint="One per line. Customers pick from these at checkout.">
          <Textarea rows={4} value={draft.barangays} onChange={set("barangays")} />
        </Field>
        <Field label="Delivery base fee (₱)" hint="Empty: the global setting.">
          <Input inputMode="decimal" value={draft.base} onChange={set("base")} />
        </Field>
        <Field label="Delivery fee per km (₱)" hint="Empty: the global setting.">
          <Input inputMode="decimal" value={draft.perKm} onChange={set("perKm")} />
        </Field>
        <Field label="Minimum delivery fee (₱)" hint="Optional.">
          <Input inputMode="decimal" value={draft.minFee} onChange={set("minFee")} />
        </Field>
      </div>
      {draft.base !== "" && draft.perKm !== "" && (
        <p className="text-sm text-muted">
          Example: 2.5 km → ₱
          {Math.max(Number(draft.base) + Number(draft.perKm) * 2.5, Number(draft.minFee || 0)).toFixed(2)}{" "}
          (before rounding).
        </p>
      )}
      {outside && (
        <div role="alert" className="grid gap-2 rounded-control bg-warning-soft p-3 text-warning">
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
      {save.isError && !outside && (
        <p role="alert" className="text-danger">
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
    </form>
  );
}

function AreaRow({ area }: { area: AdminArea }) {
  const [editing, setEditing] = useState(false);
  return (
    <article
      aria-label={area.name}
      className="grid gap-2 rounded-card border border-line bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">
          {area.name} <span className="font-normal text-muted">· {area.province}</span>
        </h2>
        <Badge tone={!area.active ? "danger" : area.paused ? "warning" : "good"}>
          {!area.active ? "Off" : area.paused ? "Paused" : "Working"}
        </Badge>
      </div>
      <p className="text-sm text-muted">
        {Number(area.radius_km)} km radius · {area.shops} shops ·{" "}
        {(area.barangays ?? []).length} barangays
      </p>
      {editing ? (
        <AreaForm area={area} onDone={() => setEditing(false)} />
      ) : (
        <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setEditing(true)}>
          Edit
        </Button>
      )}
    </article>
  );
}

export function AreasScreen() {
  const areas = useAdminAreas();
  const [adding, setAdding] = useState(false);

  return (
    <section aria-labelledby="areas-heading" className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 id="areas-heading" className="text-2xl font-bold">
          Service areas
        </h1>
        {!adding && <Button onClick={() => setAdding(true)}>Add area</Button>}
      </div>
      <p className="text-muted">
        Shops get their area from their map pin, and customers&apos; pins must be inside the
        shop&apos;s area. Areas can&apos;t overlap.
      </p>
      {adding && (
        <Card>
          <AreaForm onDone={() => setAdding(false)} />
        </Card>
      )}
      {areas.isPending && <LoadingState label="Loading areas…" />}
      {areas.isError && (
        <ErrorState message="Areas could not be loaded." onRetry={() => void areas.refetch()} />
      )}
      {areas.data?.length === 0 && <EmptyState title="No areas yet." />}
      <div className="grid gap-3 xl:grid-cols-2">
        {areas.data?.map((area) => <AreaRow key={area.id} area={area} />)}
      </div>
    </section>
  );
}
