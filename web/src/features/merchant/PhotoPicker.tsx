"use client";

/**
 * Choose a product or shop photo with a preview before saving (M3). The
 * parent decides when to upload: `onChange(file)` for a new photo,
 * `onChange("remove")` to take the current one off, `onChange(null)` to undo.
 */
import Image from "next/image";
import { useEffect, useId, useMemo } from "react";

import { Button } from "@/components/ui/button";

export type PhotoChoice = File | "remove" | null;

type PhotoPickerProps = {
  label: string;
  current?: string | null;
  choice: PhotoChoice;
  onChange: (choice: PhotoChoice) => void;
};

export function PhotoPicker({ label, current, choice, onChange }: PhotoPickerProps) {
  const id = useId();
  const preview = useMemo(
    () => (choice instanceof File ? URL.createObjectURL(choice) : null),
    [choice],
  );
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const shown = preview ?? (choice === "remove" ? null : current || null);

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      {shown ? (
        <div className="relative h-40 w-full overflow-hidden rounded-control bg-placeholder md:w-64">
          <Image src={shown} alt="Photo preview" fill sizes="16rem" unoptimized className="object-cover" />
        </div>
      ) : (
        <p className="text-sm text-muted">No photo yet. Customers see a grey box.</p>
      )}
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="text-sm"
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
      <div className="flex flex-wrap gap-2">
        {choice !== null && (
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
            Undo photo change
          </Button>
        )}
        {shown && (
          <Button variant="secondary" size="sm" onClick={() => onChange("remove")}>
            Remove photo
          </Button>
        )}
      </div>
      <p className="text-xs text-muted">JPEG, PNG or WebP. Large photos are made smaller.</p>
    </div>
  );
}
