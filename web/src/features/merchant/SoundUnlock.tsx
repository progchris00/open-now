"use client";

/**
 * N1: browsers block sound until the page is tapped once; ask for that tap.
 * It floats over the page, so hiding it after the first tap never moves the
 * buttons under the person's finger.
 */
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
      className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-control bg-warning-soft px-4 py-3 font-bold text-warning shadow-lg xl:bottom-6"
    >
      Tap to turn on order sound
    </button>
  );
}
