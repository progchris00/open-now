"use client";

/**
 * C8: with the Senior/PWD discount ticked, the customer picks a saved ID or
 * uploads one (consent required). The shop sees it before accepting; the
 * rider still checks the real ID at the door.
 */
import { useState } from "react";

import { useDiscountIds, useUploadDiscountId } from "@/api/account";
import { errorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";

export function DiscountIdPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const ids = useDiscountIds();
  const upload = useUploadDiscountId();
  const [kind, setKind] = useState<"senior" | "pwd">("senior");
  const [name, setName] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const usable = (ids.data ?? []).filter((row) => row.status !== "rejected");

  return (
    <div className="grid gap-3 rounded-control border border-line p-3">
      {usable.length > 0 && (
        <fieldset className="grid gap-1">
          <legend className="font-bold">Your ID</legend>
          {usable.map((row) => (
            <label key={row.id} className="flex items-center gap-2">
              <input
                type="radio"
                name="discount-id"
                checked={value === row.id}
                onChange={() => onChange(row.id)}
              />
              {row.kind === "pwd" ? "PWD" : "Senior"} ID of {row.name_on_id}
            </label>
          ))}
        </fieldset>
      )}
      <div className="grid gap-2">
        <p className="font-bold">{usable.length ? "Or upload another ID" : "Upload your ID"}</p>
        <Field label="ID type">
          <Select value={kind} onChange={(e) => setKind(e.target.value as "senior")}>
            <option value="senior">Senior citizen</option>
            <option value="pwd">PWD</option>
          </Select>
        </Field>
        <Field label="Name on the ID">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Photo of the ID">
          <Input
            type="file"
            accept="image/*"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
          />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          Openow and the shop may view this ID only to check the discount.
        </label>
        <Button
          variant="secondary"
          className="justify-self-start"
          disabled={!consent || !photo || name.trim().length < 2 || upload.isPending}
          onClick={() =>
            photo &&
            upload.mutate(
              { kind, name_on_id: name.trim(), photo },
              { onSuccess: (row) => onChange(row.id) },
            )
          }
        >
          Upload ID
        </Button>
        {upload.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(upload.error, "The ID could not be uploaded.")}
          </p>
        )}
      </div>
      <p className="text-sm text-muted">
        The discount is for the ID holder&apos;s own order. Show the real ID to the rider at
        the door.
      </p>
    </div>
  );
}
