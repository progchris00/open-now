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

const TONES = {
  app: { muted: "text-muted", on: "bg-brand", off: "bg-line", knob: "bg-surface", danger: "text-danger" },
  admin: { muted: "text-ad-muted", on: "bg-ad-green", off: "bg-ad-line", knob: "bg-ad-surface", danger: "text-ad-red" },
};
type Tone = keyof typeof TONES;

function Switch({
  label,
  hint,
  on,
  onChange,
  tone = "app",
}: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (on: boolean) => void;
  tone?: Tone;
}) {
  const t = TONES[tone];
  const id = label.toLowerCase().replace(/\W+/g, "-");
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p id={id} className="font-bold">
          {label}
        </p>
        <p className={cn("text-sm", t.muted)}>{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={id}
        onClick={() => onChange(!on)}
        className={cn("relative h-7 w-12 shrink-0 rounded-full", on ? t.on : t.off)}
      >
        <span
          aria-hidden
          className={cn(
            "absolute top-1 left-1 size-5 rounded-full transition-transform",
            t.knob,
            on && "translate-x-5",
          )}
        />
      </button>
    </div>
  );
}

/**
 * UI20-2: also for riders and admins (messages, pokes, offers), with the
 * words for each; the switches are shared (order-alert's flags).
 */
const WORDS = {
  merchant: { heading: "New order alerts", sound: "Order sound", soundHint: "A sound and vibration when an order arrives.", footer: "Texts for new orders always stay on, so you never miss one." },
  rider: { heading: "Alerts", sound: "Sound", soundHint: "A chime for new offers and messages while Openow is in the background.", footer: "" },
  admin: { heading: "Alerts", sound: "Sound", soundHint: "A chime for new messages from shops and riders while this tab is in the background.", footer: "" },
};

export function AlertSettings({ who = "merchant", tone = "app" }: { who?: keyof typeof WORDS; tone?: Tone }) {
  const words = WORDS[who];
  const t = TONES[tone];
  const [sound, setSound] = useState(orderSoundOn);
  const [browser, setBrowser] = useState(browserNotificationsOn);
  const [note, setNote] = useState("");

  return (
    <div className="grid gap-3">
      <h2 className="text-xl font-bold">{words.heading}</h2>
      <Switch
        label={words.sound}
        hint={words.soundHint}
        tone={tone}
        on={sound}
        onChange={(on) => {
          setOrderSound(on);
          setSound(on);
        }}
      />
      <Switch
        label="Browser notifications"
        hint="Shown even when this tab is in the background."
        tone={tone}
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
        <p role="alert" className={cn("text-sm", t.danger)}>
          {note}
        </p>
      )}
      {words.footer && <p className={cn("text-sm", t.muted)}>{words.footer}</p>}
    </div>
  );
}
