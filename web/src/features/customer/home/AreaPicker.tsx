"use client";

/**
 * C1a (phone) / C1b (desktop): pick a pilot area on the first visit.
 * A3: "Use my location" finds the area containing the phone; the list stays
 * as the fallback.
 */
import { useState } from "react";

import { locateArea, useAreas } from "@/api/catalog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";

type AreaPickerProps = { onPick: (areaId: number) => void };

export function AreaPicker({ onPick }: AreaPickerProps) {
  const areas = useAreas();
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState("");

  const useLocation = () => {
    if (!navigator.geolocation) {
      setNote("This phone can't share its location. Pick your town below.");
      return;
    }
    setLocating(true);
    setNote("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locateArea(coords.latitude, coords.longitude)
          .then((area) => onPick(area.id))
          .catch(() =>
            setNote("Openow doesn't deliver there yet. Pick a town below if you're nearby."),
          )
          .finally(() => setLocating(false));
      },
      () => {
        setLocating(false);
        setNote("Location is off. Pick your town below.");
      },
      { enableHighAccuracy: false, timeout: 10_000 },
    );
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_28rem] xl:items-start">
      <div className="hidden xl:grid xl:gap-3">
        <p className="text-sm font-extrabold tracking-widest text-brand uppercase">
          Openow
        </p>
        <p className="text-4xl font-bold">Local shops, cash on delivery.</p>
        <p className="text-muted">Pick your town to see the shops open near you.</p>
      </div>
      <Card aria-labelledby="area-heading" className="grid gap-4">
        <div>
          <h1 id="area-heading" className="text-2xl font-bold">
            Where are you?
          </h1>
          <p className="text-muted">We remember it next time.</p>
        </div>
        <Button variant="secondary" onClick={useLocation} disabled={locating}>
          {locating ? "Finding you…" : "Use my location"}
        </Button>
        {note && (
          <p role="status" className="text-sm text-muted">
            {note}
          </p>
        )}
        {areas.isPending && <LoadingState label="Loading areas…" />}
        {areas.isError && (
          <ErrorState
            message="Areas could not be loaded."
            onRetry={() => void areas.refetch()}
          />
        )}
        {areas.data && (
          <ul className="grid gap-2">
            {areas.data.map((area) => (
              <li key={area.id}>
                <button
                  type="button"
                  onClick={() => onPick(area.id)}
                  className="flex w-full items-center justify-between rounded-control border border-line bg-surface px-4 py-3 text-left hover:bg-canvas"
                >
                  <span className="font-bold">{area.name}</span>
                  <span className="text-sm text-muted">{area.province}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
