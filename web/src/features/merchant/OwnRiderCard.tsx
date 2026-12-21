"use client";

/** M8: "We deliver with our own rider", moved here from Store hours. */
import { errorMessage } from "@/api/client";
import { useHours, useSetHours } from "@/api/merchant";
import { Card } from "@/components/ui/card";

export function OwnRiderCard() {
  const hours = useHours();
  const save = useSetHours();
  if (!hours.data) return null;
  return (
    <Card className="grid gap-2">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={hours.data.uses_own_rider}
          disabled={save.isPending}
          onChange={(event) =>
            save.mutate({ ...hours.data, uses_own_rider: event.target.checked })
          }
          className="size-4 accent-brand"
        />
        We deliver with our own rider (no pickup payment; the service fee still applies)
      </label>
      {save.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(save.error, "The setting could not be saved.")}
        </p>
      )}
    </Card>
  );
}
