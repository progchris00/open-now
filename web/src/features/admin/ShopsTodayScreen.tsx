"use client";

/**
 * A4 Today's shops and area pause (S4-07.2): each shop's check-in answer
 * (with the private reason) and open state, and the one-tap area pause
 * with the reason customers see. Phone: the table scrolls sideways.
 */
import { useState } from "react";

import { useAreas } from "@/api/catalog";
import { type Area } from "@/api/catalog";
import { usePauseArea, useShopsToday } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

const ANSWERS: Record<string, string> = {
  usual: "Usual hours",
  different: "Different hours",
  closed: "Closed",
};

function PauseButton({ area }: { area: Area }) {
  const pause = usePauseArea();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (area.paused) {
    return (
      <Button variant="secondary" onClick={() => pause.mutate({ id: area.id, paused: false, reason: "" })}>
        Resume {area.name}
      </Button>
    );
  }
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Pause {area.name}
      </Button>
      {open && (
        <Dialog title={`Pause ${area.name}`} onClose={() => setOpen(false)}>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              pause.mutate(
                { id: area.id, paused: true, reason: reason.trim() },
                { onSuccess: () => setOpen(false) },
              );
            }}
          >
            <Field label="Reason customers see">
              <Input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            {pause.isError && (
              <p role="alert" className="text-danger">
                {errorMessage(pause.error, "The area could not be paused.")}
              </p>
            )}
            <Button type="submit" variant="danger" disabled={pause.isPending}>
              Pause ordering
            </Button>
          </form>
        </Dialog>
      )}
    </>
  );
}

export function ShopsTodayScreen() {
  const areas = useAreas();
  const [picked, setPicked] = useState<number | null>(null);
  const areaId = picked ?? areas.data?.[0]?.id ?? null;
  const shops = useShopsToday(areaId);
  const area = areas.data?.find((item) => item.id === areaId);

  if (areas.isPending) return <LoadingState />;
  if (areas.isError) return <ErrorState message="Areas could not be loaded." />;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Today&apos;s shops</h1>
        <div className="flex items-end gap-2">
          <Field label="Area">
            <Select value={String(areaId ?? "")} onChange={(e) => setPicked(Number(e.target.value))}>
              {areas.data.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          {area && <PauseButton area={area} />}
        </div>
      </div>
      {area?.paused && (
        <p role="alert" className="rounded-card bg-warning-soft p-3 text-warning">
          {area.name} is paused: {area.pause_reason}
        </p>
      )}
      {shops.isPending && <LoadingState />}
      {shops.data?.length === 0 && <EmptyState title="No shops in this area." />}
      {shops.data && shops.data.length > 0 && (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas">
              <tr>
                <th className="p-3">Shop</th>
                <th className="p-3">Check-in</th>
                <th className="p-3">Open now</th>
              </tr>
            </thead>
            <tbody>
              {shops.data.map((shop) => (
                <tr key={shop.id} className="border-t border-line">
                  <td className="p-3 font-bold">{shop.name}</td>
                  <td className="p-3">
                    {shop.answer ? ANSWERS[shop.answer] : "No answer yet"}
                    {shop.reason && <span className="text-muted"> · {shop.reason}</span>}
                    {shop.message && <span className="text-muted"> · “{shop.message}”</span>}
                  </td>
                  <td className="p-3">
                    <Badge tone={shop.is_open ? "good" : "neutral"}>{shop.is_open ? "Open" : "Closed"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
