"use client";

/** N1: browsers block sound until the page is tapped once; ask for that tap. */
import { useEffect, useState } from "react";

import { onSoundUnlocked, orderSoundOn, soundUnlocked, unlockSound } from "@/lib/order-alert";

export function SoundUnlock() {
  const [unlocked, setUnlocked] = useState(soundUnlocked);
  useEffect(() => {
    const unsubscribe = onSoundUnlocked(() => setUnlocked(true));
    const tap = () => unlockSound();
    window.addEventListener("pointerdown", tap, { once: true });
    return () => {
      unsubscribe();
      window.removeEventListener("pointerdown", tap);
    };
  }, []);
  if (unlocked || !orderSoundOn()) return null;
  return (
    <button
      type="button"
      onClick={unlockSound}
      className="rounded-control bg-warning-soft p-3 text-left font-bold text-warning"
    >
      Tap to turn on order sound
    </button>
  );
}
