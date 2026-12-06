"use client";

/**
 * C1 Pin picker on the delivery details step: tap to place the pin, drag
 * to adjust, or Use my location. Says how far the pin is from the shop and
 * warns when it is farther than the shop usually delivers. The pin is
 * optional: without it the address and landmark guide the rider.
 */
import { useState } from "react";

import type { MapConfig } from "@/components/map/config";
import { type MapDriver, MapPin, type MapPoint } from "@/components/map/MapPin";
import { Button } from "@/components/ui/button";

type PinPickerProps = {
  driver?: MapDriver;
  config?: MapConfig;
  /** Where the map opens: the shop. */
  center: MapPoint;
  pin: MapPoint | null;
  onPinChange: (point: MapPoint | null) => void;
  shopName: string;
  distanceKm?: string;
  far?: boolean;
  /** A3: why this pin can't get a delivery (outside the area or too far). */
  undeliverable?: string;
};

function km(value: string): string {
  return String(Number(Number(value).toFixed(1)));
}

export function PinPicker({
  driver,
  config,
  center,
  pin,
  onPinChange,
  shopName,
  distanceKm,
  far,
  undeliverable,
}: PinPickerProps) {
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState("");

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setProblem("This phone can't share its location. Tap the map instead.");
      return;
    }
    setLocating(true);
    setProblem("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onPinChange({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      () => {
        setLocating(false);
        setProblem("Your location could not be found. Tap the map instead.");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <fieldset className="grid gap-2">
      <legend className="font-bold">Pin on the map (optional)</legend>
      <div className="h-64 md:h-80">
        <MapPin driver={driver} config={config} center={center} pin={pin} onPinChange={onPinChange} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={locate} disabled={locating}>
          {locating ? "Finding you…" : "Use my location"}
        </Button>
        {pin && (
          <Button variant="ghost" size="sm" onClick={() => onPinChange(null)}>
            Remove pin
          </Button>
        )}
      </div>
      {!pin && (
        <p className="text-sm text-muted">Tap the map where the rider should go, or drag the pin.</p>
      )}
      {pin && distanceKm !== undefined && (
        <p className="text-sm text-muted">
          Pin is {km(distanceKm)} km from {shopName}.
        </p>
      )}
      {pin && undeliverable ? (
        <p role="alert" className="rounded-control bg-danger/10 p-2 text-sm text-danger">
          {undeliverable} Move the pin to place the order.
        </p>
      ) : pin && far && (
        <p role="alert" className="rounded-control bg-warning-soft p-2 text-sm text-warning">
          This pin is far from the shop. Check it is right; the delivery fee is higher and the
          shop may call you.
        </p>
      )}
      {problem && <p className="text-sm text-danger">{problem}</p>}
    </fieldset>
  );
}
