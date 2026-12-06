"use client";

/**
 * N1: how the shop hears about new orders. Texts for new orders always
 * stay on, so turning the sound off never leaves the shop without alerts.
 * The browser asks about notifications only when this switch is turned on.
 */
import { useState } from "react";

import {
  browserNotificationsOn,
  orderSoundOn,
  setBrowserNotifications,
  setOrderSound,
} from "@/lib/order-alert";
import { cn } from "@/lib/cn";

function Switch({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = label.toLowerCase().replace(/\W+/g, "-");
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p id={id} className="font-bold">
          {label}
        </p>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={id}
        onClick={() => onChange(!on)}
        className={cn("relative h-7 w-12 shrink-0 rounded-full", on ? "bg-brand" : "bg-line")}
      >
        <span
          aria-hidden
          className={cn(
            "absolute top-1 left-1 size-5 rounded-full bg-surface transition-transform",
            on && "translate-x-5",
          )}
        />
      </button>
    </div>
  );
}

export function AlertSettings() {
  const [sound, setSound] = useState(orderSoundOn);
  const [browser, setBrowser] = useState(browserNotificationsOn);
  const [note, setNote] = useState("");

  return (
    <div className="grid gap-3">
      <h2 className="text-xl font-bold">New order alerts</h2>
      <Switch
        label="Order sound"
        hint="A sound and vibration when an order arrives."
        on={sound}
        onChange={(on) => {
          setOrderSound(on);
          setSound(on);
        }}
      />
      <Switch
        label="Browser notifications"
        hint="Shown even when this tab is in the background."
        on={browser}
        onChange={async (on) => {
          if (on && typeof Notification !== "undefined") {
            const answer = await Notification.requestPermission();
            if (answer !== "granted") {
              setNote("Your browser blocked notifications. Allow them in its settings.");
              return;
            }
          }
          setNote("");
          setBrowserNotifications(on);
          setBrowser(on);
        }}
      />
      {note && (
        <p role="alert" className="text-sm text-danger">
          {note}
        </p>
      )}
      <p className="text-sm text-muted">Texts for new orders always stay on, so you never miss one.</p>
    </div>
  );
}
