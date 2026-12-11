"use client";

/**
 * M6: the shop's details. A new name for an approved shop waits for an
 * admin; the pickup pin must stay inside the service area.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { type MerchantShop, useUpdateProfile } from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PlacePicker } from "@/components/places/PlacePicker";
import { Field, Input, Textarea } from "@/components/ui/field";

export function ProfileForm({ shop }: { shop: MerchantShop }) {
  const save = useUpdateProfile();
  const [draft, setDraft] = useState({
    name: shop.name,
    description: shop.description ?? "",
    barangay: shop.barangay,
    place: (shop.place as string | null | undefined) ?? null,
    street: shop.street ?? "",
    landmark: shop.landmark ?? "",
    latitude: String(shop.latitude),
    longitude: String(shop.longitude),
    has_storefront: shop.has_storefront ?? true,
  });
  const set = (key: keyof typeof draft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [key]: event.target.value });

  return (
    <Card>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const { place, ...rest } = draft;
          save.mutate({
            ...rest,
            ...(place ? { place } : {}),
            name: draft.name.trim(),
            latitude: Number(draft.latitude),
            longitude: Number(draft.longitude),
          });
        }}
      >
        <h2 className="text-xl font-bold">Shop details</h2>
        <Field label="Shop name" hint="After approval, a new name is checked by Openow first.">
          <Input required value={draft.name} onChange={set("name")} />
        </Field>
        {shop.pending_name && (
          <p role="status" className="rounded-control bg-warning-soft p-2 text-warning">
            New name waiting for review: {shop.pending_name}
          </p>
        )}
        <Field label="Description">
          <Textarea rows={3} value={draft.description} onChange={set("description")} />
        </Field>
        <PlacePicker
          value={draft.place}
          onChange={(picked) => setDraft({ ...draft, place: picked?.code ?? null, barangay: picked?.name ?? draft.barangay })}
        />
        {!draft.place && draft.barangay && (
          <p className="text-sm text-muted">Saved as “{draft.barangay}”. Choose it from the list to make it exact.</p>
        )}
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Street">
            <Input value={draft.street} onChange={set("street")} />
          </Field>
          <Field label="Landmark">
            <Input value={draft.landmark} onChange={set("landmark")} />
          </Field>
          <Field label="Pickup pin latitude" hint="Riders pick up here.">
            <Input inputMode="decimal" value={draft.latitude} onChange={set("latitude")} />
          </Field>
          <Field label="Pickup pin longitude">
            <Input inputMode="decimal" value={draft.longitude} onChange={set("longitude")} />
          </Field>
        </div>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={draft.has_storefront}
            onChange={(e) => setDraft({ ...draft, has_storefront: e.target.checked })}
          />
          I have a physical store customers can visit
        </label>
        {!draft.has_storefront && (
          <p className="text-sm text-muted">Your street and landmark are shown only to riders.</p>
        )}
        {save.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(save.error, "Your details could not be saved.")}
          </p>
        )}
        {save.isSuccess && <p role="status">Saved.</p>}
        <Button type="submit" className="justify-self-start" disabled={save.isPending}>
          Save details
        </Button>
      </form>
    </Card>
  );
}
